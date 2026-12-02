import { occurrenceArea } from '@ecosuitability/geo-utils';
import type { UploadDatasetFormat } from '@ecosuitability/contracts';
import { hashFile } from '@/lib/direct-upload';
import { setFileDerivation } from '@/lib/upload-derivations';
import type { PredictorSubsetReason } from './predictor-subset';
import { requestFromPool } from './raster-worker-pool';

export type PredictorUploadReason =
  | PredictorSubsetReason
  | 'archive'
  | 'no-occurrences'
  | 'occurrence-format'
  | 'occurrence-columns'
  | 'failed';

/** The file to upload for one selected predictor, and why it is the original when it is. */
export type PreparedPredictor = {
  original: File;
  file: File;
  reason?: PredictorUploadReason;
  // Columns and rows of the original, when its header could be read.
  dimensions?: { width: number; height: number };
};

// The upload covers one and a half times the automatic buffer, so moderate buffer changes in
// Configuration still find data without adding the originals again.
export const uploadBufferFactor = 1.5;

const original = (
  file: File,
  reason: PredictorUploadReason,
  dimensions?: PreparedPredictor['dimensions']
): PreparedPredictor => ({
  original: file,
  file,
  reason,
  ...(dimensions ? { dimensions } : {}),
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
  if (!occurrence || occurrence.files.length === 0) {
    return predictors.map((file) => original(file, 'no-occurrences'));
  }
  // XLSX and GeoPackage occurrences are not read in the browser; the runtime crops originals.
  if (!['csv', 'geojson', 'shapefile'].includes(occurrence.format)) {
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
          return original(file, result.reason, result.dimensions);
        }
        const subset = new File([result.blob], file.name, {
          type: file.type || 'image/tiff',
          lastModified: file.lastModified,
        });
        // The original is hashed when the upload starts, so preparing stays quick.
        setFileDerivation(subset, async () => ({
          kind: 'geotiff-subset',
          original: { name: file.name, size: file.size, sha256: await hashFile(file) },
          window: result.window,
          originalBounds: [...result.originalBounds],
          coveredBufferKm: uploadArea.bufferKm,
        }));
        return {
          original: file,
          file: subset,
          dimensions: { width: result.window.width, height: result.window.height },
        };
      } catch (error) {
        if (signal?.aborted) {
          throw error;
        }
        return original(file, 'failed');
      }
    })
  );
};
