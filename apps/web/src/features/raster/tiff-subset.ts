/**
 * Copies the compressed strips or tiles of a GeoTIFF that intersect an area into a new, smaller
 * GeoTIFF. Their bytes are copied unchanged and never decoded, so values, compression,
 * predictor, NoData and CRS stay exactly as they are. Only the header is rewritten, in the file's
 * own byte order. The scientific runtime crops, aligns and checks every upload again; this only
 * reduces the bytes that are uploaded. Files are read in bounded slices and never whole.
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
  | {
      status: 'original';
      reason: SubsetFallbackReason;
      originalBounds?: GeographicBounds;
      dimensions?: { width: number; height: number };
    };

class MalformedTiff extends Error {}

type Entry = {
  tag: number;
  type: number;
  count: number;
  // Raw value bytes in the file's byte order.
  data: Uint8Array;
};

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
  tileLength: 323,
  tileOffsets: 324,
  tileByteCounts: 325,
  subIfds: 330,
  modelPixelScale: 33550,
  modelTiepoint: 33922,
  modelTransformation: 34264,
  geoKeyDirectory: 34735,
  gdalMetadata: 42112,
} as const;

// Statistics would describe the whole original, and these tags point at data that is not copied.
const droppedTags = new Set([270, 280, 281, 305, 306, 315, 316, 340, 341, 34665, 34853, 40965]);

// Rewritten for the subset.
const rewrittenTags = new Set<number>([
  tags.imageWidth,
  tags.imageLength,
  tags.stripOffsets,
  tags.stripByteCounts,
  tags.tileOffsets,
  tags.tileByteCounts,
  tags.modelTiepoint,
  tags.gdalMetadata,
]);

const maximumEntries = 1024;

const maximumImages = 64;

const geographicModel = 2;

const degreeUnits = 9102;

const pixelIsPoint = 2;

class TiffReader {
  public constructor(
    private readonly file: Blob,
    public readonly littleEndian: boolean,
    // BigTIFF uses 8-byte offsets and counts.
    public readonly big: boolean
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

  private offset(view: DataView, position: number): number {
    if (!this.big) {
      return view.getUint32(position, this.littleEndian);
    }
    const value = view.getBigUint64(position, this.littleEndian);
    if (value > BigInt(Number.MAX_SAFE_INTEGER)) {
      throw new MalformedTiff('A BigTIFF offset is too large.');
    }
    return Number(value);
  }

  public async ifd(offset: number): Promise<{ entries: Map<number, Entry>; next: number }> {
    const countSize = this.big ? 8 : 2;
    const entrySize = this.big ? 20 : 12;
    const valueSize = this.big ? 8 : 4;
    const countView = this.view(await this.bytes(offset, countSize));
    const count = this.big ? this.offset(countView, 0) : countView.getUint16(0, this.littleEndian);
    if (count === 0 || count > maximumEntries) {
      throw new MalformedTiff('A TIFF directory has an invalid entry count.');
    }
    const table = await this.bytes(offset + countSize, count * entrySize + valueSize);
    const view = this.view(table);
    const entries = new Map<number, Entry>();
    for (let index = 0; index < count; index += 1) {
      const start = index * entrySize;
      const tag = view.getUint16(start, this.littleEndian);
      const type = view.getUint16(start + 2, this.littleEndian);
      const valueCount = this.big
        ? this.offset(view, start + 4)
        : view.getUint32(start + 4, this.littleEndian);
      const size = typeSizes[type];
      if (!size) {
        continue;
      }
      const length = size * valueCount;
      const valueStart = start + (this.big ? 12 : 8);
      const data =
        length <= valueSize
          ? table.slice(valueStart, valueStart + length)
          : await this.bytes(this.offset(view, valueStart), length);
      entries.set(tag, { tag, type, count: valueCount, data });
    }
    return { entries, next: this.offset(view, count * entrySize) };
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
        case 17:
          return Number(view.getBigInt64(offset, this.littleEndian));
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

// Longitude intervals of the area that fall on the raster, after shifting by whole turns.
const longitudeIntervals = (
  area: GeographicBounds,
  west: number,
  east: number
): Array<[number, number]> =>
  [-360, 0, 360].flatMap((shift): Array<[number, number]> => {
    const from = Math.max(west, area[0] + shift);
    const to = Math.min(east, area[2] + shift);
    return from < to ? [[from, to]] : [];
  });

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

// The subset is always a classic TIFF, so 8-byte integers are written as 4-byte ones.
const classicEntry = (reader: TiffReader, entry: Entry): Entry | undefined => {
  if (entry.type === 13 || entry.type === 18) {
    return undefined;
  }
  if (entry.type !== 16 && entry.type !== 17) {
    return entry;
  }
  const values = reader.numbers(entry);
  const signed = entry.type === 17;
  if (values.some((value) => (signed ? Math.abs(value) > 2 ** 31 - 1 : value > 2 ** 32 - 1))) {
    return undefined;
  }
  const data = new Uint8Array(values.length * 4);
  const view = new DataView(data.buffer);
  values.forEach((value, index) => {
    if (signed) {
      view.setInt32(index * 4, value, reader.littleEndian);
    } else {
      view.setUint32(index * 4, value, reader.littleEndian);
    }
  });
  return { tag: entry.tag, type: signed ? 9 : 4, count: values.length, data };
};

const even = (value: number): number => value + (value % 2);

// Writes a classic TIFF header and directory, followed by the blocks at the returned offsets.
const writeHeader = (
  littleEndian: boolean,
  entries: Entry[],
  offsetsTag: number,
  blockCounts: readonly number[]
): Uint8Array => {
  const sorted = [...entries].sort((left, right) => left.tag - right.tag);
  let cursor = 8 + 2 + sorted.length * 12 + 4;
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
  const blockOffsets: number[] = [];
  let next = dataStart;
  for (const count of blockCounts) {
    blockOffsets.push(count === 0 ? 0 : next);
    next += count;
  }
  placed.find(({ entry }) => entry.tag === offsetsTag)!.entry.data = encode(
    littleEndian,
    4,
    blockOffsets
  );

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
  return header;
};

// Strips span the whole width, so only rows are selected; tiles select rows and columns.
type Layout = {
  blockWidth: number;
  blockHeight: number;
  across: number;
  tiled: boolean;
  offsets: number[];
  counts: number[];
};

const layout = (
  reader: TiffReader,
  entries: Map<number, Entry>,
  width: number,
  height: number,
  size: number
): Layout => {
  const tiled = entries.has(tags.tileWidth);
  const blockWidth = tiled ? (number(reader, entries, tags.tileWidth) ?? 0) : width;
  const blockHeight = tiled
    ? (number(reader, entries, tags.tileLength) ?? 0)
    : Math.min(height, number(reader, entries, tags.rowsPerStrip) ?? height);
  const offsets = reader.numbers(entries.get(tiled ? tags.tileOffsets : tags.stripOffsets));
  const counts = reader.numbers(entries.get(tiled ? tags.tileByteCounts : tags.stripByteCounts));
  const across = blockWidth > 0 ? Math.ceil(width / blockWidth) : 0;
  const down = blockHeight > 0 ? Math.ceil(height / blockHeight) : 0;
  if (
    across < 1 ||
    down < 1 ||
    offsets.length !== across * down ||
    counts.length !== offsets.length ||
    offsets.some((offset, index) => counts[index]! > 0 && offset + counts[index]! > size)
  ) {
    throw new MalformedTiff('The TIFF blocks do not match the image.');
  }
  return { blockWidth, blockHeight, across, tiled, offsets, counts };
};

// What to copy: the blocks around an area, or exactly the blocks of a recorded window.
type Target = { area: GeographicBounds } | { window: SubsetWindow };

const plan = async (
  file: Blob,
  target: Target,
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
  const header = new DataView(start.buffer);
  const magic = header.getUint16(2, littleEndian);
  if (magic !== 42 && magic !== 43) {
    return { status: 'original', reason: 'not-tiff' };
  }
  const big = magic === 43;
  if (big && (header.getUint16(4, littleEndian) !== 8 || header.getUint16(6, littleEndian) !== 0)) {
    throw new MalformedTiff('The BigTIFF header is invalid.');
  }
  const reader = new TiffReader(file, littleEndian, big);
  const firstOffset = big
    ? Number(header.getBigUint64(8, littleEndian))
    : header.getUint32(4, littleEndian);

  const first = await reader.ifd(firstOffset);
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
  const dimensions = { width, height };
  const blocks = layout(reader, entries, width, height, file.size);
  if (blocks.offsets.length === 1) {
    return { status: 'original', reason: 'single-strip', dimensions };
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
    return { status: 'original', reason: 'unplaceable', dimensions };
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
    return { status: 'original', reason: 'unplaceable', dimensions };
  }
  let firstRow: number;
  let lastRow: number;
  let firstColumn: number;
  let lastColumn: number;
  if ('window' in target) {
    const { window } = target;
    if (
      window.width !== width ||
      window.height !== height ||
      window.rows < 1 ||
      window.columns < 1 ||
      window.row + window.rows > height ||
      window.column + window.columns > width
    ) {
      return { status: 'original', reason: 'malformed', originalBounds, dimensions };
    }
    firstRow = window.row;
    lastRow = window.row + window.rows;
    firstColumn = window.column;
    lastColumn = window.column + window.columns;
  } else {
    const { area } = target;
    const longitudes = longitudeIntervals(area, left, right);
    if (area[1] >= top || area[3] <= bottom || longitudes.length === 0) {
      return { status: 'original', reason: 'no-overlap', originalBounds, dimensions };
    }
    firstRow = Math.max(0, Math.floor((top - area[3]) / scaleY));
    lastRow = Math.min(height, Math.ceil((top - area[1]) / scaleY));
    // An area split by the raster's edge keeps every column.
    const [westOnRaster, eastOnRaster] =
      blocks.tiled && longitudes.length === 1 ? longitudes[0]! : [left, right];
    firstColumn = Math.max(0, Math.floor((westOnRaster - left) / scaleX));
    lastColumn = Math.min(width, Math.ceil((eastOnRaster - left) / scaleX));
  }
  const blockRows = [
    Math.floor(firstRow / blocks.blockHeight),
    Math.floor((lastRow - 1) / blocks.blockHeight),
  ] as const;
  const blockColumns = [
    Math.floor(firstColumn / blocks.blockWidth),
    Math.floor((lastColumn - 1) / blocks.blockWidth),
  ] as const;
  const row = blockRows[0] * blocks.blockHeight;
  const rows = Math.min(height, (blockRows[1] + 1) * blocks.blockHeight) - row;
  const column = blockColumns[0] * blocks.blockWidth;
  const columns = Math.min(width, (blockColumns[1] + 1) * blocks.blockWidth) - column;
  if (rows === height && columns === width) {
    return { status: 'original', reason: 'whole-area', originalBounds, dimensions };
  }

  const selected: number[] = [];
  for (let blockRow = blockRows[0]; blockRow <= blockRows[1]; blockRow += 1) {
    for (let blockColumn = blockColumns[0]; blockColumn <= blockColumns[1]; blockColumn += 1) {
      selected.push(blockRow * blocks.across + blockColumn);
    }
  }
  const blockOffsets = selected.map((index) => blocks.offsets[index]!);
  const blockCounts = selected.map((index) => blocks.counts[index]!);
  const offsetsTag = blocks.tiled ? tags.tileOffsets : tags.stripOffsets;
  const countsTag = blocks.tiled ? tags.tileByteCounts : tags.stripByteCounts;
  const output: Entry[] = [];
  for (const entry of entries.values()) {
    if (droppedTags.has(entry.tag) || rewrittenTags.has(entry.tag)) {
      continue;
    }
    const classic = classicEntry(reader, entry);
    if (classic) {
      output.push(classic);
    }
  }
  const sizeType = (tag: number) => (entries.get(tag)!.type === 3 ? 3 : 4);
  output.push(
    {
      tag: tags.imageWidth,
      type: sizeType(tags.imageWidth),
      count: 1,
      data: encode(littleEndian, sizeType(tags.imageWidth), [columns]),
    },
    {
      tag: tags.imageLength,
      type: sizeType(tags.imageLength),
      count: 1,
      data: encode(littleEndian, sizeType(tags.imageLength), [rows]),
    },
    {
      tag: offsetsTag,
      type: 4,
      count: blockCounts.length,
      data: new Uint8Array(4 * blockCounts.length),
    },
    {
      tag: countsTag,
      type: 4,
      count: blockCounts.length,
      data: encode(littleEndian, 4, blockCounts),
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
        tiepoint[3]! + (column - tiepoint[0]!) * scaleX,
        tiepoint[4]! + (tiepoint[1]! - row) * scaleY,
        tiepoint[5]!,
      ]),
    }
  );
  const metadata = filteredMetadata(entries.get(tags.gdalMetadata));
  if (metadata) {
    output.push(metadata);
  }

  const headerBytes = writeHeader(littleEndian, output, offsetsTag, blockCounts);
  const copied = blockCounts.reduce((total, count) => total + count, 0);
  if (headerBytes.length + copied > (1 - minimumSaving) * file.size) {
    return { status: 'original', reason: 'small-saving', originalBounds, dimensions };
  }

  // Adjacent blocks are copied as one slice; slices of a File are read only when needed.
  const parts: BlobPart[] = [headerBytes.buffer as ArrayBuffer];
  let rangeStart = -1;
  let rangeEnd = -1;
  blockOffsets.forEach((offset, index) => {
    const count = blockCounts[index]!;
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
    window: { row, rows, column, columns, width, height },
    originalBounds,
    bounds: [
      left + column * scaleX,
      top - (row + rows) * scaleY,
      left + (column + columns) * scaleX,
      top - row * scaleY,
    ],
  };
};

const run = async (operation: () => Promise<TiffSubsetResult>): Promise<TiffSubsetResult> => {
  try {
    return await operation();
  } catch (error) {
    if (error instanceof MalformedTiff) {
      return { status: 'original', reason: 'malformed' };
    }
    throw error;
  }
};

/**
 * Plans and builds the subset of `file` that covers `area`, or says why the original should be
 * uploaded instead. `minimumSaving` is the share of the file that the subset must save.
 */
export const subsetGeoTiff = async (
  file: Blob,
  area: GeographicBounds,
  minimumSaving = 0.3
): Promise<TiffSubsetResult> => run(() => plan(file, { area }, minimumSaving));

/**
 * Rebuilds the subset of a recorded window, for example to resume an upload after a reload. The
 * same original and window always give the same bytes.
 */
export const subsetGeoTiffWindow = async (
  file: Blob,
  window: SubsetWindow
): Promise<TiffSubsetResult> => run(() => plan(file, { window }, 0));
