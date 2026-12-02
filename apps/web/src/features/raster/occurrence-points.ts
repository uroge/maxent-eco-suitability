/**
 * Reads occurrence locations from a CSV file with the column rules of the scientific profile: a
 * file qualifies only when exactly one column is named like a longitude and one like a latitude.
 * The result only decides how much of each predictor to upload; the runtime reads the file again.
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
