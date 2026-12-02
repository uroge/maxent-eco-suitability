import { areaCoverage, automaticAreaShare, type OccurrenceArea } from '@ecosuitability/geo-utils';
import { subsetGeoTiff, type SubsetFallbackReason, type TiffSubsetResult } from './tiff-subset';

export type PredictorSubsetReason = SubsetFallbackReason | 'large-study-area';

export type PredictorSubsetResult =
  | Extract<TiffSubsetResult, { status: 'subset' }>
  | {
      status: 'original';
      reason: PredictorSubsetReason;
      dimensions?: { width: number; height: number };
    };

/**
 * Subsets a predictor to `uploadArea` when the automatic study area would apply to the original.
 * When the automatic area covers half of the original or more, the runtime uses the whole
 * predictor area, so the original is uploaded.
 */
export const predictorSubset = async (
  file: Blob,
  automaticArea: OccurrenceArea,
  uploadArea: OccurrenceArea['bounds']
): Promise<PredictorSubsetResult> => {
  const result = await subsetGeoTiff(file, uploadArea);
  if (result.status !== 'subset') {
    return { status: 'original', reason: result.reason, dimensions: result.dimensions };
  }
  const { share } = areaCoverage(automaticArea, result.originalBounds, {
    width: result.window.width,
    height: result.window.height,
  });
  if (share >= automaticAreaShare) {
    return {
      status: 'original',
      reason: 'large-study-area',
      dimensions: { width: result.window.width, height: result.window.height },
    };
  }
  return result;
};
