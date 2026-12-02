import { occurrenceArea } from '@ecosuitability/geo-utils';
import type { UploadDatasetFormat } from '@ecosuitability/contracts';
import { hashFile } from '@/lib/direct-upload';
import { setFileDerivation } from '@/lib/upload-derivations';
import type { PredictorSubsetReason } from './predictor-subset';
import { requestFromPool } from './raster-worker-pool';

export type PredictorUploadReason =
  PredictorSubsetReason | 'archive' | 'occurrence-format' | 'occurrence-columns' | 'failed';

/** The file to upload for one selected predictor, and why it is the original when it is. */
export type PreparedPredictor = {
  original: File;
  file: File;
  reason?: PredictorUploadReason;
};

// The upload covers one and a half times the automatic buffer, so moderate buffer changes in
// Configuration still find data without adding the originals again.
export const uploadBufferFactor = 1.5;

const original = (file: File, reason: PredictorUploadReason): PreparedPredictor => ({
  original: file,
  file,
  reason,
});

/**
 * Replaces each predictor with the part around the occurrences when that saves enough upload. It
 * never fails: any problem uploads the original, which the scientific runtime crops the same way.
 */
export const preparePredictorUploads = async (
  occurrence: { format: UploadDatasetFormat; files: File[] } | undefined,
  predictors: File[],
  signal?: AbortSignal
): Promise<PreparedPredictor[]> => {
  // XLSX and GeoPackage occurrences are not read in the browser; the runtime crops originals.
  if (!occurrence || !['csv', 'geojson', 'shapefile'].includes(occurrence.format)) {
    return predictors.map((file) => original(file, 'occurrence-format'));
  }
  const points = await requestFromPool(
    'occurrence-points',
    { format: occurrence.format, files: occurrence.files },
    signal
  ).catch(() => null);
  const automaticArea = points ? occurrenceArea(points) : null;
  const uploadArea = automaticArea
    ? occurrenceArea(points!, automaticArea.bufferKm * uploadBufferFactor)
    : null;
  if (!automaticArea || !uploadArea) {
    return predictors.map((file) => original(file, 'occurrence-columns'));
  }
  return Promise.all(
    predictors.map(async (file): Promise<PreparedPredictor> => {
      if (!/\.tiff?$/i.test(file.name)) {
        return original(file, 'archive');
      }
      try {
        const result = await requestFromPool(
          'subset',
          { file, automaticArea, uploadArea: uploadArea.bounds },
          signal
        );
        if (result.status === 'original') {
          return original(file, result.reason);
        }
        const subset = new File([result.blob], file.name, {
          type: file.type || 'image/tiff',
          lastModified: file.lastModified,
        });
        setFileDerivation(subset, {
          kind: 'geotiff-subset',
          original: { name: file.name, size: file.size, sha256: await hashFile(file, signal) },
          window: result.window,
          originalBounds: [...result.originalBounds],
          coveredBufferKm: uploadArea.bufferKm,
        });
        return { original: file, file: subset };
      } catch (error) {
        if (signal?.aborted) {
          throw error;
        }
        return original(file, 'failed');
      }
    })
  );
};
