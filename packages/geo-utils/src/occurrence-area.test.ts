import { describe, expect, it } from 'vitest';
import { areaCoverage, automaticBufferKm, occurrenceArea } from './occurrence-area';

describe('occurrence area', () => {
  it('limits the automatic buffer', () => {
    expect(automaticBufferKm(0)).toBe(100);
    expect(automaticBufferKm(800)).toBe(200);
    expect(automaticBufferKm(9000)).toBe(500);
  });

  it('surrounds a single location with a circle', () => {
    const area = occurrenceArea([[10, 0]])!;
    expect(area.spanKm).toBe(0);
    expect(area.bufferKm).toBe(100);
    // One degree is 111.195 km on this sphere.
    expect(area.bounds[0]).toBeCloseTo(10 - 100 / 111.195, 2);
    expect(area.bounds[3]).toBeCloseTo(100 / 111.195, 2);
  });

  it('measures the span of real locations and buffers a quarter of it', () => {
    const area = occurrenceArea([
      [6.3, 45.04],
      [14.67, 46.83],
      [12.5, 47.17],
    ])!;
    expect(area.spanKm).toBeGreaterThan(660);
    expect(area.spanKm).toBeLessThan(690);
    expect(area.bufferKm).toBeCloseTo(area.spanKm / 4, 6);
    expect(area.bounds[1]).toBeLessThan(44);
    expect(area.bounds[3]).toBeGreaterThan(48);
  });

  it('keeps longitudes continuous across the antimeridian', () => {
    const area = occurrenceArea([
      [179, -15],
      [-179, -16],
    ])!;
    expect(area.bounds[2] - area.bounds[0]).toBeLessThan(6);
    expect(area.spanKm).toBeLessThan(260);
  });

  it('rejects worldwide locations and areas around a pole', () => {
    expect(
      occurrenceArea([
        [-100, 40],
        [80, -30],
      ])
    ).toBeNull();
    expect(occurrenceArea([[0, 89.9]])).toBeNull();
    expect(occurrenceArea([])).toBeNull();
  });

  it('estimates the covered share and cells of a grid', () => {
    const area = occurrenceArea([[10, 45]], 200)!;
    const coverage = areaCoverage(area, [-180, -60, 180, 90], { width: 8640, height: 3600 });
    const circle = Math.PI * 200 ** 2;
    expect(coverage.share).toBeCloseTo(
      circle / (2 * Math.PI * 6371 ** 2 * (1 + Math.sin(Math.PI / 3))),
      5
    );
    const cellKm2 = (111.195 / 24) ** 2 * Math.cos((45 * Math.PI) / 180);
    expect(coverage.cells / (circle / cellKm2)).toBeCloseTo(1, 1);
  });

  it('counts both sides of the antimeridian', () => {
    const area = occurrenceArea([[180, 0]], 100)!;
    const whole = areaCoverage(area, [-180, -60, 180, 90], { width: 3600, height: 1500 });
    const west = areaCoverage(area, [0, -60, 180, 90], { width: 1800, height: 1500 });
    expect(west.cells / whole.cells).toBeCloseTo(0.5, 1);
  });
});
