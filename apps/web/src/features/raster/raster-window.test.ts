import { describe, expect, it } from 'vitest';
import { decodeRasterWindow } from './raster-window';

function bytes(hex: string): ArrayBuffer {
  return Uint8Array.from(hex.match(/../g)!, (byte) => Number.parseInt(byte, 16)).buffer;
}

describe('raster window wire format', () => {
  // Produced by services/tiles/app/suitability.py with an overview and three cells.
  const overview =
    '455352310300000001000000030001000000003f0000c07f0000803f00000000000000000000f03f00000000000000400000000000000840000000000000104000000000000014400000000000001840';
  const empty = '45535231000000000000000001000000';

  it('preserves NoData and reads the aligned centers of an odd-sized overview', () => {
    const window = decodeRasterWindow(bytes(overview));
    expect(window).toMatchObject({ width: 3, height: 1, overview: 1 });
    expect([...window.scores]).toEqual([0.5, NaN, 1]);
    expect([...window.centers!]).toEqual([1, 2, 3, 4, 5, 6]);
  });

  it('accepts an empty statistical window and rejects truncated input', () => {
    expect(decodeRasterWindow(bytes(empty))).toMatchObject({ width: 0, height: 0, overview: 0 });
    expect(() => decodeRasterWindow(bytes(overview.slice(0, -2)))).toThrow(
      'Invalid suitability window format.'
    );
  });
});
