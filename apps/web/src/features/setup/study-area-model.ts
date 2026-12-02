import type {
  AnalysisInputManifest,
  AnalysisInputProfile,
  GeographicBounds,
  StudyAreaConfiguration,
} from '@ecosuitability/contracts';
import {
  areaCoverage,
  automaticAreaShare,
  occurrenceArea,
  type OccurrenceArea,
} from '@ecosuitability/geo-utils';

export type StudyAreaPreviewModel = {
  extent: GeographicBounds;
  points: [number, number][];
  // Null when the whole shared predictor area is used.
  area: OccurrenceArea | null;
  cells: number;
  totalCells: number;
};

const isPoint = (value: unknown): value is { geometry: { coordinates: [number, number] } } => {
  const coordinates = (value as { geometry?: { coordinates?: unknown } } | null)?.geometry
    ?.coordinates;
  return (
    Array.isArray(coordinates) && Number.isFinite(coordinates[0]) && Number.isFinite(coordinates[1])
  );
};

const isGeographic = (bounds: readonly number[]): boolean =>
  bounds[0]! >= -180.001 && bounds[2]! <= 180.001 && bounds[1]! >= -90.001 && bounds[3]! <= 90.001;

// Estimates the study area for display. Preflight is authoritative.
export function studyAreaPreview(
  profile: AnalysisInputProfile,
  studyArea: StudyAreaConfiguration
): StudyAreaPreviewModel | null {
  const rasters = profile.rasters;
  if (!rasters.length || rasters.some((raster) => !isGeographic(raster.bounds))) {
    return null;
  }
  const extent: GeographicBounds = [
    Math.max(...rasters.map(({ bounds }) => bounds[0])),
    Math.max(...rasters.map(({ bounds }) => bounds[1])),
    Math.min(...rasters.map(({ bounds }) => bounds[2])),
    Math.min(...rasters.map(({ bounds }) => bounds[3])),
  ];
  if (extent[0] >= extent[2] || extent[1] >= extent[3]) {
    return null;
  }
  const resolution = [0, 1].map((axis) =>
    Math.max(...rasters.map((raster) => raster.resolution[axis]!))
  );
  const grid = {
    width: Math.round((extent[2] - extent[0]) / resolution[0]!),
    height: Math.round((extent[3] - extent[1]) / resolution[1]!),
  };
  const totalCells = grid.width * grid.height;
  const points = (profile.spatialPreview?.features ?? [])
    .filter(isPoint)
    .map(({ geometry }): [number, number] => [geometry.coordinates[0], geometry.coordinates[1]]);
  const whole = { extent, points, area: null, cells: totalCells, totalCells };
  if (studyArea.strategy === 'predictor-intersection') {
    return whole;
  }
  const area = occurrenceArea(
    points,
    studyArea.strategy === 'occurrence-buffer' ? studyArea.bufferKm : undefined
  );
  if (!area) {
    return whole;
  }
  const coverage = areaCoverage(area, extent, grid);
  if (studyArea.strategy === 'automatic' && coverage.share >= automaticAreaShare) {
    return whole;
  }
  return { extent, points, area, cells: coverage.cells, totalCells };
}

/**
 * The smallest buffer around the occurrences that every predictor subset covers, or undefined
 * when all predictors were uploaded whole.
 */
export const uploadedBufferKm = (inputs: AnalysisInputManifest): number | undefined => {
  const covered = inputs.datasets
    .filter(({ dataset }) => dataset.kind === 'predictor')
    .flatMap(({ files }) => files.map((file) => file.derivation?.coveredBufferKm))
    .filter((value): value is number => value !== undefined);
  return covered.length > 0 ? Math.min(...covered) : undefined;
};
