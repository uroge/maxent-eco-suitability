import { z } from 'zod';

export const suitabilityWindowFormat = {
  mediaType: 'application/octet-stream',
  magic: 0x31525345,
  headerBytes: 16,
  maxBytes: 2 * 1024 * 1024,
  maxCells: 65_536,
  tileSize: 256,
  centersFlag: 1,
  estimatedFlag: 2,
} as const;

const coordinate = (minimum: number, maximum: number) =>
  z.string().trim().min(1).pipe(z.coerce.number<string>().finite().min(minimum).max(maximum));

export const suitabilityWindowQuerySchema = z.union([
  z
    .strictObject({
      z: coordinate(0, 22).pipe(z.number().int()),
      x: coordinate(0, 4_194_303).pipe(z.number().int()),
      y: coordinate(0, 4_194_303).pipe(z.number().int()),
    })
    .refine(({ z, x, y }) => x < 2 ** z && y < 2 ** z, 'Invalid tile coordinates'),
  z
    .strictObject({
      west: coordinate(-180, 180),
      south: coordinate(-85.051129, 85.051129),
      east: coordinate(-180, 180),
      north: coordinate(-85.051129, 85.051129),
    })
    .refine(({ west, south, east, north }) => west < east && south < north, 'Invalid bounds'),
]);

export type SuitabilityWindowQuery = z.infer<typeof suitabilityWindowQuerySchema>;
