import type { Map as MapLibreMap } from 'maplibre-gl';

// TerraDraw's MapLibre adapter names its polygon outline layer `td-polygon-outline`.
const drawnOutline = /^td-.*-outline$/;

const outlineDash = [2.5, 1.5];

/**
 * Draws a wide light line under the drawn-area outline and dashes the outline,
 * so the area reads as an ink-on-paper double stroke over any suitability ramp.
 */
export function addAreaHalo(map: MapLibreMap, haloColor: string, width: number): () => void {
  const outlines = map
    .getStyle()
    .layers.filter(
      (layer): layer is Extract<typeof layer, { source: string }> =>
        layer.type === 'line' && drawnOutline.test(layer.id) && 'source' in layer
    );
  const haloIds = outlines.map((outline) => {
    const id = `${outline.id}-halo`;
    map.addLayer(
      {
        id,
        type: 'line',
        source: outline.source,
        paint: { 'line-color': haloColor, 'line-width': width },
      },
      outline.id
    );
    map.setPaintProperty(outline.id, 'line-dasharray', outlineDash);

    return id;
  });

  return () => {
    for (const id of haloIds) {
      if (map.getLayer(id)) {
        map.removeLayer(id);
      }
    }
  };
}
