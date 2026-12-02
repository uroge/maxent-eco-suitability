import { describe, expect, it, vi } from 'vitest';
import { addAreaHalo } from './area-halo';

const fakeMap = (layers: { id: string; type: string; source?: string }[]) => {
  const added: unknown[] = [];
  const map = {
    getStyle: () => ({ layers }),
    addLayer: vi.fn((layer: unknown, beforeId?: string) => added.push([layer, beforeId])),
    getLayer: vi.fn((id: string) => layers.find((layer) => layer.id === id)),
    removeLayer: vi.fn(),
    setPaintProperty: vi.fn(),
  };

  return { added, map };
};

describe('addAreaHalo', () => {
  it('draws a wide paper line beneath each drawn-area outline and dashes the outline', () => {
    const { added, map } = fakeMap([
      { id: 'basemap', type: 'background' },
      { id: 'building-outline', type: 'line', source: 'openmaptiles' },
      { id: 'td-polygon-outline', type: 'line', source: 'td-polygon' },
    ]);

    addAreaHalo(map as never, '#ffffff', 6);

    expect(added).toEqual([
      [
        {
          id: 'td-polygon-outline-halo',
          type: 'line',
          source: 'td-polygon',
          paint: { 'line-color': '#ffffff', 'line-width': 6 },
        },
        'td-polygon-outline',
      ],
    ]);
    expect(map.setPaintProperty).toHaveBeenCalledWith(
      'td-polygon-outline',
      'line-dasharray',
      [2.5, 1.5]
    );
  });

  it('removes the halo again', () => {
    const { map } = fakeMap([{ id: 'td-polygon-outline', type: 'line', source: 'td-polygon' }]);
    const remove = addAreaHalo(map as never, '#ffffff', 6);
    map.getLayer.mockReturnValue({ id: 'td-polygon-outline-halo', type: 'line' });

    remove();

    expect(map.removeLayer).toHaveBeenCalledWith('td-polygon-outline-halo');
  });
});
