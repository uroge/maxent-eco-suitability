import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { mapColor } from './map-colors';

// Stands in for the browser: each supported CSS color and the pixel it paints.
const painted = new Map<string, [number, number, number]>([
  ['#ff3b30', [255, 59, 48]],
  ['#f80', [255, 136, 0]],
  ['rgb(1 2 3)', [1, 2, 3]],
  ['oklch(0.6 0.2 260)', [38, 120, 235]],
]);

function stubCanvas() {
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation((() => {
    let pixel: [number, number, number] = [0, 0, 0];
    return {
      set fillStyle(value: string) {
        pixel = painted.get(value) ?? pixel;
      },
      fillRect: vi.fn(),
      getImageData: () => ({ data: Uint8ClampedArray.from([...pixel, 255]) }),
    };
  }) as never);
  vi.stubGlobal('CSS', { supports: (_property: string, value: string) => painted.has(value) });
}

describe('map colors', () => {
  beforeEach(stubCanvas);

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    document.documentElement.removeAttribute('style');
  });

  it.each([
    ['#ff3b30', '#ff3b30'],
    ['#f80', '#ff8800'],
    ['rgb(1 2 3)', '#010203'],
    ['oklch(0.6 0.2 260)', '#2678eb'],
  ])('resolves the brand color %s', (value, hex) => {
    document.documentElement.style.setProperty('--exploration-overlay', value);
    expect(mapColor('--exploration-overlay')).toBe(hex);
  });

  it.each(['not-a-color', ''])('rejects the invalid color "%s"', (value) => {
    document.documentElement.style.setProperty('--exploration-overlay', value);
    expect(() => mapColor('--exploration-overlay')).toThrow('--exploration-overlay');
  });
});
