import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { suitabilityRampColor, suitabilityRamps } from './suitability-ramp';

const luminance = (hex: string): number => {
  const value = Number.parseInt(hex.slice(1), 16);
  const [r, g, b] = [(value >> 16) & 255, (value >> 8) & 255, value & 255].map((channel) => {
    const linear = channel / 255;

    return linear <= 0.04045 ? linear / 12.92 : ((linear + 0.055) / 1.055) ** 2.4;
  });

  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
};

describe('suitability ramps', () => {
  it('defines the six-stop Terrain ramp from sand to deep forest', () => {
    expect(suitabilityRamps.terrain).toEqual([
      '#efe9d6',
      '#d6cf8c',
      '#97b86a',
      '#4e9361',
      '#1d6650',
      '#0f3d3b',
    ]);
  });

  it('darkens monotonically so it reads in greyscale', () => {
    const values = suitabilityRamps.terrain.map(luminance);

    for (let index = 1; index < values.length; index += 1) {
      expect(values[index]!).toBeLessThan(values[index - 1]!);
    }
  });

  it('interpolates colours between stops and clamps outside 0–1', () => {
    expect(suitabilityRampColor('terrain', 0)).toBe('#efe9d6');
    expect(suitabilityRampColor('terrain', 1)).toBe('#0f3d3b');
    expect(suitabilityRampColor('terrain', 1.4)).toBe('#0f3d3b');
    expect(suitabilityRampColor('terrain', 0.1)).toBe('#e3dcb1');
  });
});

describe('ramp copies outside TypeScript', () => {
  const repository = new URL('../../../', import.meta.url);
  const read = (path: string) => readFileSync(new URL(path, repository), 'utf8');

  it('matches the tile service colour stops', () => {
    const python = read('services/tiles/app/colors.py');
    const stops = /TERRAIN_STOPS = \(([^)]*)\)/.exec(python)?.[1] ?? '';

    expect([...stops.matchAll(/"(#[0-9a-f]{6})"/gi)].map(([, hex]) => hex!.toLowerCase())).toEqual([
      ...suitabilityRamps.terrain,
    ]);
  });

  it('matches the web suitability tokens', () => {
    const css = read('packages/ui/src/styles.css');
    const tokens = suitabilityRamps.terrain.map(
      (_, index) => new RegExp(`--suitability-${index}: (#[0-9a-f]{6});`, 'i').exec(css)?.[1]
    );

    expect(tokens).toEqual([...suitabilityRamps.terrain]);
  });
});
