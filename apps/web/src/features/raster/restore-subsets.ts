import type { ActiveUploadDataset } from '@ecosuitability/contracts';
import { setFileDerivation } from '@/lib/upload-derivations';
import { requestFromPool } from './raster-worker-pool';

export type RestoredFiles = { files: File[] } | { message: string };

const megabytes = (bytes: number): string => `${(bytes / 1e6).toFixed(1)} MB`;

/**
 * Turns the originals a user selects to resume an upload back into the subsets that were being
 * uploaded. The recorded window rebuilds the same bytes, so the occurrences are not needed and the
 * usual name, size and checksum checks then find the upload to continue.
 */
export const restoreSubsetFiles = async (
  upload: ActiveUploadDataset,
  selected: File[],
  signal?: AbortSignal
): Promise<RestoredFiles> => {
  const subsets = upload.files.filter((file) => file.derivation);
  if (subsets.length === 0) {
    return { files: selected };
  }
  const restored: File[] = [];
  for (const expected of subsets) {
    const derivation = expected.derivation!;
    const original = selected.find(
      (file) => file.name === derivation.original.name && file.size === derivation.original.size
    );
    if (!original) {
      return {
        message: `Select the original ${derivation.original.name} (${megabytes(derivation.original.size)}) that this upload was made from.`,
      };
    }
    const result = await requestFromPool(
      'subset-window',
      { file: original, window: derivation.window },
      signal
    ).catch((error: unknown) => {
      if (signal?.aborted) {
        throw error;
      }
      return null;
    });
    if (result?.status !== 'subset' || result.blob.size !== expected.size) {
      return {
        message: `The selected ${original.name} differs from the file this upload was made from. Select the same original, or remove this upload and add the files again.`,
      };
    }
    const file = new File([result.blob], expected.originalName, {
      type: original.type || 'image/tiff',
      lastModified: original.lastModified,
    });
    setFileDerivation(file, async () => derivation);
    restored.push(file);
  }
  return { files: restored };
};
