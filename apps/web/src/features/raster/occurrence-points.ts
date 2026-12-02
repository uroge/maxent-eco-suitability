/**
 * Reads occurrence locations, in longitude and latitude, from the occurrence files. CSV files
 * follow the column rules of the scientific profile: exactly one column must be named like a
 * longitude and one like a latitude. GeoJSON and Shapefiles must be in WGS 84 longitude and
 * latitude. The result only decides how much of each predictor to upload; the runtime reads the
 * files again, and anything uncertain returns null so that the originals are uploaded.
 */

type Position = [number, number];

// The profile reads at most 501 rows, and analyses accept at most 500 records.
const maximumRows = 501;

const maximumBytes = 5 * 1024 * 1024;

const separators = [',', '\t', ';', '|', ':'];

const longitudeNames = ['longitude', 'lon', 'lng', 'long', 'x'];

const latitudeNames = ['latitude', 'lat', 'y'];

const normalized = (name: string): string => name.toLowerCase().replace(/[^a-z0-9]/g, '');

// Splits CSV text into rows of fields, honouring quotes, until enough rows are read.
const parseRows = (text: string, separator: string, limit: number): string[][] => {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let quoted = false;
  for (let index = 0; index < text.length && rows.length < limit; index += 1) {
    const character = text[index]!;
    if (quoted) {
      if (character === '"' && text[index + 1] === '"') {
        field += '"';
        index += 1;
      } else if (character === '"') {
        quoted = false;
      } else {
        field += character;
      }
    } else if (character === '"' && field === '') {
      quoted = true;
    } else if (character === separator) {
      row.push(field);
      field = '';
    } else if (character === '\n' || character === '\r') {
      if (character === '\r' && text[index + 1] === '\n') {
        index += 1;
      }
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else {
      field += character;
    }
  }
  if ((field !== '' || row.length > 0) && rows.length < limit) {
    row.push(field);
    rows.push(row);
  }
  return rows;
};

/** Valid longitude and latitude pairs, or null when the columns are missing or ambiguous. */
export const csvOccurrencePoints = async (file: Blob): Promise<Position[] | null> => {
  const text = (await file.slice(0, maximumBytes).text()).replace(/^﻿/, '');
  const firstLine = text.split(/\r?\n/, 1)[0] ?? '';
  const separator = separators
    .map((candidate) => ({ candidate, count: parseRows(firstLine, candidate, 1)[0]?.length ?? 0 }))
    .reduce((best, next) => (next.count > best.count ? next : best));
  if (separator.count < 2) {
    return null;
  }
  const [header, ...records] = parseRows(text, separator.candidate, maximumRows + 1);
  const names = (header ?? []).map((name) => normalized(name.trim()));
  const longitude = names.flatMap((name, index) => (longitudeNames.includes(name) ? [index] : []));
  const latitude = names.flatMap((name, index) => (latitudeNames.includes(name) ? [index] : []));
  if (longitude.length !== 1 || latitude.length !== 1) {
    return null;
  }
  const points: Position[] = [];
  for (const record of records) {
    const x = Number(record[longitude[0]!]?.trim());
    const y = Number(record[latitude[0]!]?.trim());
    if (
      record[longitude[0]!]?.trim() &&
      record[latitude[0]!]?.trim() &&
      Number.isFinite(x) &&
      Number.isFinite(y) &&
      Math.abs(x) <= 180 &&
      Math.abs(y) <= 90
    ) {
      points.push([x, y]);
    }
  }
  return points.length > 0 ? points : null;
};

const maximumGeoJsonBytes = 20 * 1024 * 1024;

const geographicCrsNames = new Set([
  'urn:ogc:def:crs:OGC:1.3:CRS84',
  'urn:ogc:def:crs:OGC::CRS84',
  'urn:ogc:def:crs:EPSG::4326',
  'EPSG:4326',
]);

const validPoint = (value: unknown): value is Position =>
  Array.isArray(value) &&
  typeof value[0] === 'number' &&
  typeof value[1] === 'number' &&
  Math.abs(value[0]) <= 180 &&
  Math.abs(value[1]) <= 90;

/** Point locations of a GeoJSON file, or null for other geometries, CRSs or large files. */
export const geojsonOccurrencePoints = async (file: Blob): Promise<Position[] | null> => {
  if (file.size > maximumGeoJsonBytes) {
    return null;
  }
  let document: unknown;
  try {
    document = JSON.parse(await file.text());
  } catch {
    return null;
  }
  const root = document as {
    type?: string;
    crs?: { properties?: { name?: string } };
    features?: Array<{ geometry?: unknown }>;
    geometry?: unknown;
  };
  const crs = root.crs?.properties?.name;
  if (root.crs !== undefined && (crs === undefined || !geographicCrsNames.has(crs))) {
    return null;
  }
  const geometries =
    root.type === 'FeatureCollection'
      ? (root.features ?? []).map((feature) => feature?.geometry)
      : root.type === 'Feature'
        ? [root.geometry]
        : [root];
  const points: Position[] = [];
  for (const geometry of geometries) {
    const { type, coordinates } = (geometry ?? {}) as { type?: string; coordinates?: unknown };
    if (type === 'Point') {
      if (validPoint(coordinates)) {
        points.push([coordinates[0], coordinates[1]]);
      }
    } else if (type === 'MultiPoint' && Array.isArray(coordinates)) {
      for (const coordinate of coordinates) {
        if (validPoint(coordinate)) {
          points.push([coordinate[0], coordinate[1]]);
        }
      }
    } else if (geometry !== null) {
      return null;
    }
  }
  return points.length > 0 ? points : null;
};

const pointShapeTypes = new Set([1, 8, 11, 18, 21, 28]);

// A projection file in WGS 84 longitude and latitude, as written by GIS software.
const isGeographicWgs84 = (projection: string): boolean =>
  /^\s*GEOGCS\[/i.test(projection) && /WGS[ _]?(19)?84/i.test(projection);

/**
 * The corners of a point Shapefile's extent, read from its header. The corners enclose every
 * point, so the area they give is never smaller than the area of the points themselves.
 */
export const shapefileOccurrencePoints = async (
  shapes: Blob,
  projection: Blob | undefined
): Promise<Position[] | null> => {
  if (!projection || projection.size > 64 * 1024 || shapes.size < 100) {
    return null;
  }
  if (!isGeographicWgs84(await projection.text())) {
    return null;
  }
  const header = new DataView(await shapes.slice(0, 100).arrayBuffer());
  if (header.getInt32(0, false) !== 9994 || !pointShapeTypes.has(header.getInt32(32, true))) {
    return null;
  }
  const [west, south, east, north] = [36, 44, 52, 60].map((offset) =>
    header.getFloat64(offset, true)
  ) as [number, number, number, number];
  const corners: Position[] = [
    [west, south],
    [west, north],
    [east, south],
    [east, north],
  ];
  return corners.every(validPoint) && west <= east && south <= north ? corners : null;
};

/** Locations of the occurrence files for any supported format, or null. */
export const occurrencePoints = async (
  format: string,
  files: readonly File[]
): Promise<Position[] | null> => {
  const named = (extension: string) =>
    files.find((file) => file.name.toLowerCase().endsWith(extension));
  if (format === 'csv' && files.length === 1) {
    return csvOccurrencePoints(files[0]!);
  }
  if (format === 'geojson' && files.length === 1) {
    return geojsonOccurrencePoints(files[0]!);
  }
  const shapes = named('.shp');
  if (format === 'shapefile' && shapes) {
    return shapefileOccurrencePoints(shapes, named('.prj'));
  }
  return null;
};
