import type { Map as MapLibreMap } from 'maplibre-gl';

const cleanups = new WeakMap<MapLibreMap, Set<() => void>>();

export function registerMapResource(map: MapLibreMap, dispose: () => void): () => void {
  let resources = cleanups.get(map);
  if (!resources) {
    resources = new Set();
    cleanups.set(map, resources);
  }
  const registered = resources;
  const cleanup = () => {
    if (registered.delete(cleanup)) {
      dispose();
    }
  };
  registered.add(cleanup);
  return cleanup;
}

export function disposeMapResources(map: MapLibreMap): void {
  cleanups.get(map)?.forEach((dispose) => dispose());
}
