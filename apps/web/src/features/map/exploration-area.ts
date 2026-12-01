import type { GeoJSONStoreFeatures } from 'terra-draw';
import { polygonRegion, type ViewFootprint } from './exploration-geometry';

// Outlives the panel and map style so closing either one does not lose the user's work.
export type ExplorationArea = {
  feature: GeoJSONStoreFeatures | null;
  footprint: ViewFootprint | null;
  error?: string;
  coordinates: string | null;
};

export type ExplorationAreaStore = {
  get: () => ExplorationArea;
  set: (next: Partial<ExplorationArea>) => void;
};

export function createExplorationAreaStore(): ExplorationAreaStore {
  let area: ExplorationArea = { feature: null, footprint: null, coordinates: null };
  return {
    get: () => area,
    set(next) {
      area = { ...area, ...next };
    },
  };
}

export function completeArea(
  feature: GeoJSONStoreFeatures,
  simple: boolean
): Pick<ExplorationArea, 'feature' | 'footprint' | 'error'> {
  const saved = { ...feature, properties: { mode: 'polygon' } } as GeoJSONStoreFeatures;
  try {
    if (feature.geometry.type !== 'Polygon' || !simple) {
      throw new Error('Edit the area so its edges do not cross.');
    }
    const region = polygonRegion(feature.geometry.coordinates[0] ?? []);
    return { feature: saved, footprint: { regions: [region], estimated: false }, error: undefined };
  } catch (error) {
    return {
      feature: saved,
      footprint: null,
      error: error instanceof Error ? error.message : 'Area unavailable.',
    };
  }
}

export function coordinateText(points: number[][]): string {
  return points.map((point) => point.join(', ')).join('\n');
}

// Returns only the points the user placed, without the one that follows the pointer.
export function sketchCoordinates(features: GeoJSONStoreFeatures[]): string | null {
  const sketch = features.find((feature) => feature.properties.currentlyDrawing === true);
  const count = sketch?.properties.committedCoordinateCount;
  if (sketch?.geometry.type !== 'Polygon' || typeof count !== 'number' || count < 1) {
    return null;
  }
  return coordinateText((sketch.geometry.coordinates[0] ?? []).slice(0, count));
}
