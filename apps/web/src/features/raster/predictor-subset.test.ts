// @vitest-environment node
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { occurrenceArea } from '@ecosuitability/geo-utils';
import { describe, expect, it } from 'vitest';
import { predictorSubset } from './predictor-subset';

const fixture = new Blob([
  readFileSync(fileURLToPath(new URL('./fixtures/uncompressed-little.tif', import.meta.url))),
]);

describe('predictorSubset', () => {
  it('subsets when the automatic area covers less than half of the original', async () => {
    const points: Array<[number, number]> = [
      [8, 45],
      [8.5, 45.4],
    ];
    const automatic = occurrenceArea(points)!;
    const upload = occurrenceArea(points, automatic.bufferKm * 1.5)!;

    await expect(predictorSubset(fixture, automatic, upload.bounds)).resolves.toMatchObject({
      status: 'subset',
    });
  });

  it('uploads the original when the runtime would use the whole predictor area', async () => {
    const points: Array<[number, number]> = [
      [6, 41.5],
      [20, 41.5],
      [13, 47],
    ];
    const automatic = occurrenceArea(points)!;

    await expect(predictorSubset(fixture, automatic, [6, 44.2, 10, 46.1])).resolves.toMatchObject({
      status: 'original',
      reason: 'large-study-area',
    });
  });
});
