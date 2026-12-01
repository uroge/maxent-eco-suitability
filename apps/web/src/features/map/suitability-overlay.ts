import type { Map as MapLibreMap, RasterTileSource } from 'maplibre-gl';
import type { RasterWorker } from '../raster/raster-worker-client';
import type { createSuitabilityWindowCache } from './suitability-window-cache';

export const suitabilityOverlayId = 'exploratory-suitability';

export function suitabilityColor(): `#${string}` {
  const color = getComputedStyle(document.documentElement)
    .getPropertyValue('--suitability-4')
    .trim();
  return color as `#${string}`;
}

export async function installSuitabilityOverlay(
  map: MapLibreMap,
  bounds: [number, number, number, number],
  initialCutoff: number,
  loadWindow: ReturnType<typeof createSuitabilityWindowCache>,
  worker: RasterWorker,
  signal: AbortSignal,
  onError: () => void
) {
  const { addProtocol, removeProtocol } = await import('maplibre-gl');
  signal.throwIfAborted();
  const scheme = `suitability-${crypto.randomUUID()}`;
  const tileUrl = (cutoff: number) => `${scheme}://mask/{z}/{x}/{y}?cutoff=${cutoff}`;
  const rgb = Number.parseInt(suitabilityColor().slice(1), 16);
  const packedColor = ((rgb >> 16) | (rgb & 0xff00) | ((rgb & 0xff) << 16) | (180 << 24)) >>> 0;
  const emptyImage = Uint8Array.from(
    atob(
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNgYAAAAAMAASsJTYQAAAAASUVORK5CYII='
    ),
    (value) => value.charCodeAt(0)
  );

  addProtocol(scheme, async ({ url }, request) => {
    try {
      const parsed = new URL(url);
      const [z, x, y] = parsed.pathname.slice(1).split('/').map(Number);
      const cutoff = Number(parsed.searchParams.get('cutoff'));
      const key = await loadWindow(
        { z: z!, x: x!, y: y! },
        AbortSignal.any([request.signal, signal])
      );
      request.signal.throwIfAborted();
      signal.throwIfAborted();
      const data = await worker.request('mask', { key, cutoff, color: packedColor });
      request.signal.throwIfAborted();
      signal.throwIfAborted();
      return { data };
    } catch (error) {
      if (request.signal.aborted || signal.aborted) {
        throw error;
      }
      onError();
      return { data: emptyImage.buffer.slice(0) };
    }
  });

  function dispose() {
    if (map.getLayer(suitabilityOverlayId)) {
      map.removeLayer(suitabilityOverlayId);
    }
    if (map.getSource(suitabilityOverlayId)) {
      map.removeSource(suitabilityOverlayId);
    }
    removeProtocol(scheme);
  }
  try {
    const vector = map
      .getStyle()
      .layers.find((layer) => layer.id.startsWith('ar_') && layer.type === 'circle');
    map.addSource(suitabilityOverlayId, {
      type: 'raster',
      tiles: [tileUrl(initialCutoff)],
      tileSize: 256,
      minzoom: 0,
      maxzoom: 22,
      bounds,
    });
    map.addLayer(
      {
        id: suitabilityOverlayId,
        type: 'raster',
        source: suitabilityOverlayId,
        paint: { 'raster-fade-duration': 0, 'raster-resampling': 'nearest' },
      },
      vector?.id
    );
  } catch (error) {
    dispose();
    throw error;
  }
  let appliedCutoff = initialCutoff;
  return {
    dispose,
    setCutoff(cutoff: number) {
      if (cutoff === appliedCutoff) {
        return;
      }
      appliedCutoff = cutoff;
      map.getSource<RasterTileSource>(suitabilityOverlayId)?.setTiles([tileUrl(cutoff)]);
    },
  };
}
