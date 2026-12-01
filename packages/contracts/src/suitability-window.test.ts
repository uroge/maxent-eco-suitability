import { describe, expect, it } from 'vitest';
import { suitabilityWindowQuerySchema } from './suitability-window';

describe('suitability window query', () => {
  it('accepts tiles and geographic ranges as distinct query forms', () => {
    expect(suitabilityWindowQuerySchema.parse({ z: '1', x: '0', y: '1' })).toEqual({
      z: 1,
      x: 0,
      y: 1,
    });
    expect(
      suitabilityWindowQuerySchema.parse({ west: '-2', south: '-1', east: '2', north: '1' })
    ).toEqual({ west: -2, south: -1, east: 2, north: 1 });
  });

  it.each([
    { z: '1', x: '2', y: '0' },
    { z: '', x: '0', y: '0' },
    { z: '0', x: '0', y: '0', key: 'another-result' },
    { west: '2', south: '-1', east: '-2', north: '1' },
  ])('rejects invalid or unexpected parameters %j', (query) => {
    expect(suitabilityWindowQuerySchema.safeParse(query).success).toBe(false);
  });
});
