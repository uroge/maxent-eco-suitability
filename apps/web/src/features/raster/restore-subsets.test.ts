// @vitest-environment node
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import type { ActiveUploadDataset } from '@ecosuitability/contracts';
import { describe, expect, it, vi } from 'vitest';
import { fileDerivation } from '@/lib/upload-derivations';
import { restoreSubsetFiles } from './restore-subsets';
import { subsetGeoTiff, subsetGeoTiffWindow } from './tiff-subset';

vi.mock('./raster-worker-pool', () => ({
  requestFromPool: async (_operation: string, input: { file: Blob; window: never }) =>
    subsetGeoTiffWindow(input.file, input.window),
}));

const bytes = readFileSync(fileURLToPath(new URL('./fixtures/tiled.tif', import.meta.url)));

const original = new File([bytes], 'bio1.tif', { type: 'image/tiff' });

const uploadOf = async () => {
  const result = await subsetGeoTiff(original, [6, 44.2, 10, 46.1]);
  if (result.status !== 'subset') {
    throw new Error('Expected a subset.');
  }
  const derivation = {
    kind: 'geotiff-subset' as const,
    original: { name: 'bio1.tif', size: original.size, sha256: 'a'.repeat(64) },
    window: result.window,
    originalBounds: [...result.originalBounds] as [number, number, number, number],
    coveredBufferKm: 250,
  };
  const upload = {
    id: 'ds_0123456789abcdef0123456789abcdef',
    kind: 'predictor',
    format: 'geotiff',
    files: [
      {
        id: 'up_0123456789abcdef0123456789abcdef',
        originalName: 'bio1.tif',
        size: result.blob.size,
        status: 'pending',
        derivation,
      },
    ],
  } as unknown as ActiveUploadDataset;
  return { upload, subset: result.blob, derivation };
};

describe('restoreSubsetFiles', () => {
  it('rebuilds the same subset from the same original after a reload', async () => {
    const { upload, subset, derivation } = await uploadOf();

    const restored = await restoreSubsetFiles(upload, [original]);
    if (!('files' in restored)) {
      throw new Error(restored.message);
    }

    const [file] = restored.files;
    expect(file!.name).toBe('bio1.tif');
    expect(Buffer.from(await file!.arrayBuffer())).toEqual(Buffer.from(await subset.arrayBuffer()));
    await expect(fileDerivation(file!)).resolves.toEqual(derivation);
  });

  it('explains when other originals are selected', async () => {
    const { upload } = await uploadOf();

    await expect(
      restoreSubsetFiles(upload, [new File(['other'], 'bio2.tif')])
    ).resolves.toMatchObject({ message: expect.stringMatching(/Select the original bio1.tif/) });

    const changed = bytes.slice();
    changed[changed.length - 1] = changed[changed.length - 1]! ^ 0xff;
    const altered = new File([changed], 'bio1.tif');
    const alteredUpload = {
      ...upload,
      files: [{ ...upload.files[0]!, size: upload.files[0]!.size + 1 }],
    };
    await expect(restoreSubsetFiles(alteredUpload, [altered])).resolves.toMatchObject({
      message: expect.stringMatching(/differs from the file this upload was made from/),
    });
  });

  it('passes files through for uploads that are not subsets', async () => {
    const upload = {
      files: [{ originalName: 'points.csv', size: 10 }],
    } as unknown as ActiveUploadDataset;
    const files = [new File(['x'], 'points.csv')];

    await expect(restoreSubsetFiles(upload, files)).resolves.toEqual({ files });
  });
});
