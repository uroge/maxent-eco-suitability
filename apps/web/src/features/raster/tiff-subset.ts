/**
 * Copies the compressed strips of a GeoTIFF that intersect an area into a new, smaller GeoTIFF.
 * Strip bytes are copied unchanged and never decoded, so values, compression, predictor, NoData
 * and CRS stay exactly as they are. Only the header is rewritten, in the file's own byte order.
 * The scientific runtime crops, aligns and checks every upload again; this only reduces bytes.
 */

/** West, south, east and north in degrees. Longitudes may pass 180 degrees. */
export type GeographicBounds = readonly [number, number, number, number];

/** Rows and columns of the original image that the subset holds. */
export type SubsetWindow = {
  row: number;
  rows: number;
  column: number;
  columns: number;
  width: number;
  height: number;
};

export type SubsetFallbackReason =
  | 'not-tiff'
  | 'malformed'
  | 'tiled'
  | 'bigtiff'
  | 'single-strip'
  | 'multi-image'
  | 'rotated'
  | 'multi-band'
  | 'unplaceable'
  | 'no-overlap'
  | 'whole-area'
  | 'small-saving';

export type TiffSubsetResult =
  | {
      status: 'subset';
      blob: Blob;
      window: SubsetWindow;
      originalBounds: GeographicBounds;
      bounds: GeographicBounds;
    }
  | { status: 'original'; reason: SubsetFallbackReason; originalBounds?: GeographicBounds };

class MalformedTiff extends Error {}

type Entry = {
  tag: number;
  type: number;
  count: number;
  // Raw value bytes in the file's byte order.
  data: Uint8Array;
};

type OutputEntry = Entry;

const typeSizes: Record<number, number> = {
  1: 1,
  2: 1,
  3: 2,
  4: 4,
  5: 8,
  6: 1,
  7: 1,
  8: 2,
  9: 4,
  10: 8,
  11: 4,
  12: 8,
  13: 4,
  16: 8,
  17: 8,
  18: 8,
};

const tags = {
  newSubfileType: 254,
  imageWidth: 256,
  imageLength: 257,
  stripOffsets: 273,
  orientation: 274,
  samplesPerPixel: 277,
  rowsPerStrip: 278,
  stripByteCounts: 279,
  tileWidth: 322,
  subIfds: 330,
  modelPixelScale: 33550,
  modelTiepoint: 33922,
  modelTransformation: 34264,
  geoKeyDirectory: 34735,
  gdalMetadata: 42112,
} as const;

// Statistics would describe the whole original, and these tags point at data that is not copied.
const droppedTags = new Set([270, 280, 281, 305, 306, 315, 316, 340, 341, 34665, 34853, 40965]);

const maximumEntries = 1024;

const maximumImages = 64;

const geographicModel = 2;

const degreeUnits = 9102;

const pixelIsPoint = 2;

class TiffReader {
  public constructor(
    private readonly file: Blob,
    public readonly littleEndian: boolean
  ) {}

  public async bytes(offset: number, length: number): Promise<Uint8Array> {
    if (
      !Number.isSafeInteger(offset) ||
      offset < 0 ||
      length < 0 ||
      offset + length > this.file.size
    ) {
      throw new MalformedTiff('A TIFF offset points outside the file.');
    }
    return new Uint8Array(await this.file.slice(offset, offset + length).arrayBuffer());
  }

  public view(bytes: Uint8Array): DataView {
    return new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  }

  public async ifd(offset: number): Promise<{ entries: Map<number, Entry>; next: number }> {
    const count = this.view(await this.bytes(offset, 2)).getUint16(0, this.littleEndian);
    if (count === 0 || count > maximumEntries) {
      throw new MalformedTiff('A TIFF directory has an invalid entry count.');
    }
    const table = await this.bytes(offset + 2, count * 12 + 4);
    const view = this.view(table);
    const entries = new Map<number, Entry>();
    for (let index = 0; index < count; index += 1) {
      const start = index * 12;
      const tag = view.getUint16(start, this.littleEndian);
      const type = view.getUint16(start + 2, this.littleEndian);
      const valueCount = view.getUint32(start + 4, this.littleEndian);
      const size = typeSizes[type];
      if (!size) {
        continue;
      }
      const length = size * valueCount;
      const data =
        length <= 4
          ? table.slice(start + 8, start + 8 + length)
          : await this.bytes(view.getUint32(start + 8, this.littleEndian), length);
      entries.set(tag, { tag, type, count: valueCount, data });
    }
    return { entries, next: view.getUint32(count * 12, this.littleEndian) };
  }

  public numbers(entry: Entry | undefined): number[] {
    if (!entry) {
      return [];
    }
    const view = this.view(entry.data);
    const size = typeSizes[entry.type]!;
    return Array.from({ length: entry.count }, (_, index) => {
      const offset = index * size;
      switch (entry.type) {
        case 1:
        case 7:
          return view.getUint8(offset);
        case 6:
          return view.getInt8(offset);
        case 3:
          return view.getUint16(offset, this.littleEndian);
        case 8:
          return view.getInt16(offset, this.littleEndian);
        case 4:
        case 13:
          return view.getUint32(offset, this.littleEndian);
        case 9:
          return view.getInt32(offset, this.littleEndian);
        case 11:
          return view.getFloat32(offset, this.littleEndian);
        case 12:
          return view.getFloat64(offset, this.littleEndian);
        case 5:
          return (
            view.getUint32(offset, this.littleEndian) /
            view.getUint32(offset + 4, this.littleEndian)
          );
        case 10:
          return (
            view.getInt32(offset, this.littleEndian) / view.getInt32(offset + 4, this.littleEndian)
          );
        default:
          return Number(view.getBigUint64(offset, this.littleEndian));
      }
    });
  }
}

const number = (reader: TiffReader, entries: Map<number, Entry>, tag: number) =>
  reader.numbers(entries.get(tag))[0];

// Key ID to value for the keys stored directly in the GeoKey directory.
const geoKeys = (reader: TiffReader, entries: Map<number, Entry>): Map<number, number> => {
  const values = reader.numbers(entries.get(tags.geoKeyDirectory));
  const keys = new Map<number, number>();
  const count = values[3] ?? 0;
  for (let index = 0; index < count; index += 1) {
    const [id, location, , value] = values.slice(4 + index * 4, 8 + index * 4);
    if (id !== undefined && location === 0 && value !== undefined) {
      keys.set(id, value);
    }
  }
  return keys;
};

const overlapsLongitudes = (area: GeographicBounds, west: number, east: number): boolean =>
  [-360, 0, 360].some((shift) => area[0] + shift < east && area[2] + shift > west);

const ascii = (value: string): Uint8Array => new TextEncoder().encode(`${value}\0`);

const filteredMetadata = (entry: Entry | undefined): Entry | undefined => {
  if (!entry) {
    return undefined;
  }
  const text = new TextDecoder().decode(entry.data).replace(/\0+$/, '');
  const kept = text.replace(/\s*<Item name="STATISTICS_[^"]*"[^>]*>[^<]*<\/Item>/g, '');
  if (!/<Item\b/.test(kept)) {
    return undefined;
  }
  const data = ascii(kept);
  return { tag: tags.gdalMetadata, type: 2, count: data.length, data };
};

const encode = (littleEndian: boolean, type: 3 | 4 | 12, values: readonly number[]): Uint8Array => {
  const size = typeSizes[type]!;
  const data = new Uint8Array(size * values.length);
  const view = new DataView(data.buffer);
  values.forEach((value, index) => {
    if (type === 3) {
      view.setUint16(index * size, value, littleEndian);
    } else if (type === 4) {
      view.setUint32(index * size, value, littleEndian);
    } else {
      view.setFloat64(index * size, value, littleEndian);
    }
  });
  return data;
};

const even = (value: number): number => value + (value % 2);

// Writes a classic TIFF header and directory whose strips follow at the returned offset.
const writeHeader = (
  littleEndian: boolean,
  entries: OutputEntry[],
  stripCounts: readonly number[]
): { header: Uint8Array; stripOffsets: number[] } => {
  const sorted = [...entries].sort((left, right) => left.tag - right.tag);
  const directorySize = 2 + sorted.length * 12 + 4;
  let cursor = 8 + directorySize;
  const placed = sorted.map((entry) => {
    if (entry.data.length <= 4) {
      return { entry, offset: -1 };
    }
    cursor = even(cursor);
    const offset = cursor;
    cursor += entry.data.length;
    return { entry, offset };
  });
  const dataStart = even(cursor);
  const stripOffsets: number[] = [];
  let next = dataStart;
  for (const count of stripCounts) {
    stripOffsets.push(count === 0 ? 0 : next);
    next += count;
  }
  const offsetsEntry = placed.find(({ entry }) => entry.tag === tags.stripOffsets)!;
  offsetsEntry.entry.data = encode(littleEndian, 4, stripOffsets);

  const header = new Uint8Array(dataStart);
  const view = new DataView(header.buffer);
  header.set(littleEndian ? [0x49, 0x49] : [0x4d, 0x4d], 0);
  view.setUint16(2, 42, littleEndian);
  view.setUint32(4, 8, littleEndian);
  view.setUint16(8, sorted.length, littleEndian);
  placed.forEach(({ entry, offset }, index) => {
    const start = 10 + index * 12;
    view.setUint16(start, entry.tag, littleEndian);
    view.setUint16(start + 2, entry.type, littleEndian);
    view.setUint32(start + 4, entry.count, littleEndian);
    if (offset < 0) {
      header.set(entry.data, start + 8);
    } else {
      view.setUint32(start + 8, offset, littleEndian);
      header.set(entry.data, offset);
    }
  });
  view.setUint32(10 + sorted.length * 12, 0, littleEndian);
  return { header, stripOffsets };
};

const plan = async (
  file: Blob,
  area: GeographicBounds,
  minimumSaving: number
): Promise<TiffSubsetResult> => {
  if (file.size < 16) {
    return { status: 'original', reason: 'not-tiff' };
  }
  const start = new Uint8Array(await file.slice(0, 16).arrayBuffer());
  const order = String.fromCharCode(start[0]!, start[1]!);
  if (order !== 'II' && order !== 'MM') {
    return { status: 'original', reason: 'not-tiff' };
  }
  const littleEndian = order === 'II';
  const reader = new TiffReader(file, littleEndian);
  const view = reader.view(start);
  const magic = view.getUint16(2, littleEndian);
  if (magic === 43) {
    return { status: 'original', reason: 'bigtiff' };
  }
  if (magic !== 42) {
    return { status: 'original', reason: 'not-tiff' };
  }

  const first = await reader.ifd(view.getUint32(4, littleEndian));
  const entries = first.entries;
  // Later images must be overviews or masks, which the subset leaves out.
  const visited = new Set<number>();
  for (let next = first.next; next !== 0;) {
    if (visited.has(next) || visited.size >= maximumImages) {
      throw new MalformedTiff('The TIFF directories form a loop.');
    }
    visited.add(next);
    const image = await reader.ifd(next);
    if (((number(reader, image.entries, tags.newSubfileType) ?? 0) & 0b101) === 0) {
      return { status: 'original', reason: 'multi-image' };
    }
    next = image.next;
  }
  if (entries.has(tags.tileWidth)) {
    return { status: 'original', reason: 'tiled' };
  }
  if (entries.has(tags.subIfds)) {
    return { status: 'original', reason: 'multi-image' };
  }
  if (
    entries.has(tags.modelTransformation) ||
    (number(reader, entries, tags.orientation) ?? 1) !== 1
  ) {
    return { status: 'original', reason: 'rotated' };
  }
  if ((number(reader, entries, tags.samplesPerPixel) ?? 1) !== 1) {
    return { status: 'original', reason: 'multi-band' };
  }

  const width = number(reader, entries, tags.imageWidth);
  const height = number(reader, entries, tags.imageLength);
  if (!width || !height) {
    throw new MalformedTiff('The TIFF has no image size.');
  }
  const rowsPerStrip = Math.min(height, number(reader, entries, tags.rowsPerStrip) ?? height);
  const offsets = reader.numbers(entries.get(tags.stripOffsets));
  const counts = reader.numbers(entries.get(tags.stripByteCounts));
  if (
    rowsPerStrip < 1 ||
    offsets.length !== Math.ceil(height / rowsPerStrip) ||
    counts.length !== offsets.length ||
    offsets.some((offset, index) => counts[index]! > 0 && offset + counts[index]! > file.size)
  ) {
    throw new MalformedTiff('The TIFF strips do not match the image.');
  }
  if (offsets.length === 1) {
    return { status: 'original', reason: 'single-strip' };
  }

  // Only rasters in longitude and latitude can be placed without reprojection.
  const scale = reader.numbers(entries.get(tags.modelPixelScale));
  const tiepoint = reader.numbers(entries.get(tags.modelTiepoint));
  const keys = geoKeys(reader, entries);
  const [scaleX, scaleY] = scale;
  if (
    tiepoint.length !== 6 ||
    !scaleX ||
    !scaleY ||
    !(scaleX > 0) ||
    !(scaleY > 0) ||
    keys.get(1024) !== geographicModel ||
    (keys.has(2054) && keys.get(2054) !== degreeUnits)
  ) {
    return { status: 'original', reason: 'unplaceable' };
  }
  const point = keys.get(1025) === pixelIsPoint ? 0.5 : 0;
  const left = tiepoint[3]! - (tiepoint[0]! + point) * scaleX;
  const top = tiepoint[4]! + (tiepoint[1]! + point) * scaleY;
  const right = left + width * scaleX;
  const bottom = top - height * scaleY;
  const originalBounds: GeographicBounds = [left, bottom, right, top];
  if (
    ![left, top, right, bottom].every(Number.isFinite) ||
    top > 90.000001 ||
    bottom < -90.000001 ||
    right - left > 360.000001
  ) {
    return { status: 'original', reason: 'unplaceable' };
  }
  if (area[1] >= top || area[3] <= bottom || !overlapsLongitudes(area, left, right)) {
    return { status: 'original', reason: 'no-overlap', originalBounds };
  }

  const firstRow = Math.max(0, Math.floor((top - area[3]) / scaleY));
  const lastRow = Math.min(height, Math.ceil((top - area[1]) / scaleY));
  const firstStrip = Math.floor(firstRow / rowsPerStrip);
  const lastStrip = Math.floor((lastRow - 1) / rowsPerStrip);
  const row = firstStrip * rowsPerStrip;
  const rows = Math.min(height, (lastStrip + 1) * rowsPerStrip) - row;
  if (rows === height) {
    return { status: 'original', reason: 'whole-area', originalBounds };
  }

  const stripOffsets = offsets.slice(firstStrip, lastStrip + 1);
  const stripCounts = counts.slice(firstStrip, lastStrip + 1);
  const output: OutputEntry[] = [];
  for (const entry of entries.values()) {
    if (
      droppedTags.has(entry.tag) ||
      entry.type === 13 ||
      entry.type === 18 ||
      entry.tag === tags.imageLength ||
      entry.tag === tags.stripOffsets ||
      entry.tag === tags.stripByteCounts ||
      entry.tag === tags.modelTiepoint ||
      entry.tag === tags.gdalMetadata
    ) {
      continue;
    }
    output.push(entry);
  }
  const lengthType = entries.get(tags.imageLength)!.type === 3 ? 3 : 4;
  output.push(
    {
      tag: tags.imageLength,
      type: lengthType,
      count: 1,
      data: encode(littleEndian, lengthType, [rows]),
    },
    {
      tag: tags.stripOffsets,
      type: 4,
      count: stripCounts.length,
      data: new Uint8Array(4 * stripCounts.length),
    },
    {
      tag: tags.stripByteCounts,
      type: 4,
      count: stripCounts.length,
      data: encode(littleEndian, 4, stripCounts),
    },
    {
      tag: tags.modelTiepoint,
      type: 12,
      count: 6,
      // The same mapping, tied to the subset's first pixel.
      data: encode(littleEndian, 12, [
        0,
        0,
        tiepoint[2]!,
        tiepoint[3]! - tiepoint[0]! * scaleX,
        tiepoint[4]! + (tiepoint[1]! - row) * scaleY,
        tiepoint[5]!,
      ]),
    }
  );
  const metadata = filteredMetadata(entries.get(tags.gdalMetadata));
  if (metadata) {
    output.push(metadata);
  }

  const { header } = writeHeader(littleEndian, output, stripCounts);
  const copied = stripCounts.reduce((total, count) => total + count, 0);
  if (header.length + copied > (1 - minimumSaving) * file.size) {
    return { status: 'original', reason: 'small-saving', originalBounds };
  }

  // Adjacent strips are copied as one slice; slices of a File are read only when needed.
  const parts: BlobPart[] = [header.buffer as ArrayBuffer];
  let rangeStart = -1;
  let rangeEnd = -1;
  stripOffsets.forEach((offset, index) => {
    const count = stripCounts[index]!;
    if (count === 0) {
      return;
    }
    if (offset === rangeEnd) {
      rangeEnd += count;
      return;
    }
    if (rangeStart >= 0) {
      parts.push(file.slice(rangeStart, rangeEnd));
    }
    rangeStart = offset;
    rangeEnd = offset + count;
  });
  if (rangeStart >= 0) {
    parts.push(file.slice(rangeStart, rangeEnd));
  }
  return {
    status: 'subset',
    blob: new Blob(parts, { type: 'image/tiff' }),
    window: { row, rows, column: 0, columns: width, width, height },
    originalBounds,
    bounds: [left, top - (row + rows) * scaleY, right, top - row * scaleY],
  };
};

/**
 * Plans and builds the subset of `file` that covers `area`, or says why the original should be
 * uploaded instead. `minimumSaving` is the share of the file that the subset must save.
 */
export const subsetGeoTiff = async (
  file: Blob,
  area: GeographicBounds,
  minimumSaving = 0.3
): Promise<TiffSubsetResult> => {
  try {
    return await plan(file, area, minimumSaving);
  } catch (error) {
    if (error instanceof MalformedTiff) {
      return { status: 'original', reason: 'malformed' };
    }
    throw error;
  }
};
