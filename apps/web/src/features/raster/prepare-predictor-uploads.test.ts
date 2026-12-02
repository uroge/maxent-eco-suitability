import { afterEach, describe, expect, it, vi } from 'vitest';
import { fileDerivation } from '@/lib/upload-derivations';
import { preparePredictorUploads } from './prepare-predictor-uploads';

const { requestFromPool, hashFile } = vi.hoisted(() => ({
  requestFromPool: vi.fn(),
  hashFile: vi.fn(async () => 'c'.repeat(64)),
}));

vi.mock('./raster-worker-pool', () => ({ requestFromPool }));

vi.mock('@/lib/direct-upload', () => ({ hashFile }));

const occurrence = {
  format: 'csv' as const,
  files: [new File(['lon,lat\n10,46\n11,47\n'], 'points.csv')],
};

const predictor = new File([new Uint8Array(1000)], 'bio1.tif', { type: 'image/tiff' });

const subset = {
  status: 'subset',
  blob: new Blob([new Uint8Array(100)]),
  window: { row: 10, rows: 20, column: 0, columns: 64, width: 64, height: 40 },
  originalBounds: [5, 40, 21, 50],
  bounds: [5, 44, 21, 47],
};

const answer = (subsetResult: unknown) => {
  requestFromPool.mockImplementation(async (operation: string) =>
    operation === 'occurrence-points'
      ? [
          [10, 46],
          [11, 47],
        ]
      : subsetResult
  );
};

afterEach(() => {
  requestFromPool.mockReset();
});

describe('preparePredictorUploads', () => {
  it('uploads the subset under the original name and describes how it was made', async () => {
    answer(subset);

    const [prepared] = await preparePredictorUploads(occurrence, [predictor]);

    expect(prepared!.file).not.toBe(predictor);
    expect(prepared!.file.name).toBe('bio1.tif');
    expect(prepared!.file.size).toBe(100);
    expect(prepared!.dimensions).toEqual({ width: 64, height: 40 });
    await expect(fileDerivation(prepared!.file)).resolves.toMatchObject({
      kind: 'geotiff-subset',
      original: { name: 'bio1.tif', size: 1000, sha256: 'c'.repeat(64) },
      window: subset.window,
      originalBounds: [5, 40, 21, 50],
    });
    expect((await fileDerivation(prepared!.file))!.coveredBufferKm).toBeGreaterThanOrEqual(150);
    // The original is hashed only when the upload needs the description.
    expect(hashFile).toHaveBeenCalledTimes(1);
  });

  it('reads GeoJSON and Shapefile occurrences in the worker', async () => {
    answer(subset);
    const files = [new File(['{}'], 'points.geojson')];

    await preparePredictorUploads({ format: 'geojson', files }, [predictor]);

    expect(requestFromPool).toHaveBeenCalledWith(
      'occurrence-points',
      { format: 'geojson', files },
      undefined
    );
  });

  it('uploads originals whenever subsetting does not apply or fails', async () => {
    answer({ status: 'original', reason: 'tiled' });
    const archive = new File(['zip'], 'bio2.zip');
    const [tiled, zipped] = await preparePredictorUploads(occurrence, [predictor, archive]);
    expect(tiled).toEqual({ original: predictor, file: predictor, reason: 'tiled' });
    expect(zipped).toMatchObject({ file: archive, reason: 'archive' });

    requestFromPool.mockImplementation(async (operation: string) => {
      if (operation === 'occurrence-points') {
        return [[10, 46]];
      }
      throw new Error('The worker failed.');
    });
    await expect(preparePredictorUploads(occurrence, [predictor])).resolves.toEqual([
      { original: predictor, file: predictor, reason: 'failed' },
    ]);

    for (const format of ['xlsx', 'gpkg'] as const) {
      await expect(
        preparePredictorUploads({ format, files: [new File([''], `points.${format}`)] }, [
          predictor,
        ])
      ).resolves.toEqual([{ original: predictor, file: predictor, reason: 'occurrence-format' }]);
    }
    await expect(preparePredictorUploads(undefined, [predictor])).resolves.toMatchObject([
      { reason: 'no-occurrences' },
    ]);

    requestFromPool.mockResolvedValue(null);
    await expect(preparePredictorUploads(occurrence, [predictor])).resolves.toMatchObject([
      { reason: 'occurrence-columns' },
    ]);
  });
});
