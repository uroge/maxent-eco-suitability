import type { Map as MapLibreMap } from 'maplibre-gl';
import { describe, expect, it, vi } from 'vitest';
import { groundFootprint, polygonRegion } from './exploration-geometry';

describe('ground footprint', () => {
  it('splits wrapped views into separate geographic windows', () => {
    const map = {
      getContainer: () => ({ clientWidth: 100, clientHeight: 100 }),
      getTerrain: () => null,
      getCenter: () => ({ lng: 180 }),
      unproject: vi.fn(([x, y]: [number, number]) => ({ lng: 175 + x / 10, lat: 5 - y / 10 })),
    };
    const result = groundFootprint(map as unknown as MapLibreMap);
    expect(result.estimated).toBe(false);
    expect(map.unproject).toHaveBeenCalledTimes(4);
    expect(result.regions.map(({ bounds }) => bounds)).toEqual([
      { west: 175, south: -5, east: 180, north: 5 },
      { west: -180, south: -5, east: -175, north: 5 },
    ]);
  });

  it('samples ground hits across the screen when terrain is enabled', () => {
    const map = {
      getContainer: () => ({ clientWidth: 80, clientHeight: 80 }),
      getTerrain: () => ({ source: 'terrain' }),
      getCenter: () => ({ lng: 0 }),
      unproject: vi.fn(([x, y]: [number, number]) => {
        if (y === 0) {
          return { lng: (x - 40) / 10, lat: 70 };
        }
        return { lng: (x - 40) / 10, lat: (40 - y) / 10 };
      }),
      project: ([lng, lat]: [number, number]) => ({ x: lng * 10 + 40, y: 40 - lat * 10 }),
    };
    const result = groundFootprint(map as unknown as MapLibreMap);
    expect(map.unproject).toHaveBeenCalledTimes(81);
    expect(result.estimated).toBe(true);
    expect(result.regions[0]?.bounds).toEqual({ west: -4, south: -4, east: 4, north: 3 });
  });
});

describe('polygon region', () => {
  it('preserves a concave ring for cell-center tests', () => {
    const region = polygonRegion([
      [0, 0],
      [3, 0],
      [3, 3],
      [1, 1],
      [0, 3],
      [0, 0],
    ]);
    expect(region.bounds).toEqual({ west: 0, south: 0, east: 3, north: 3 });
    expect(region.polygon).toHaveLength(10);
  });

  it('provides a clear error for a polygon crossing the antimeridian', () => {
    expect(() =>
      polygonRegion([
        [175, 0],
        [-177, 1],
        [175, 3],
        [175, 0],
      ])
    ).toThrow('one side of the antimeridian');
  });
});
