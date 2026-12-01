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

  const box = (west: number, east: number) => [
    [west, 0],
    [east, 0],
    [east, 10],
    [west, 10],
    [west, 0],
  ];

  it.each([
    [170, 180, 170, 180],
    [-180, -170, -180, -170],
    [180, 190, -180, -170],
    [-190, -180, 170, 180],
    [370, 375, 10, 15],
    [-5, 5, -5, 5],
  ])('places the area %d to %d at %d to %d', (west, east, expectedWest, expectedEast) => {
    expect(polygonRegion(box(west, east)).bounds).toEqual({
      west: expectedWest,
      south: 0,
      east: expectedEast,
      north: 10,
    });
  });

  it.each([
    [175, 185],
    [-185, -175],
    [535, 545],
  ])('explains that the area %d to %d crosses the antimeridian', (west, east) => {
    expect(() => polygonRegion(box(west, east))).toThrow('one side of the antimeridian');
  });
});
