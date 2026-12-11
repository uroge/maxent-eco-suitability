import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { MapCapabilities } from '@ecosuitability/contracts';
import { MapLayerPanel } from './MapLayerPanel';

const suitabilityId = 'ar_00000000000000000000000000000004';

const capabilities = {
  analysisId: 'an_0123456789abcdef0123456789abcdef',
  basemaps: [],
  layers: [
    {
      id: suitabilityId,
      label: 'Suitability',
      kind: 'suitability',
      dataType: 'raster',
      legend: [],
    },
  ],
  terrain: { available: false, layerId: null, unavailableReason: 'No DEM.' },
  bounds: [0, 0, 1, 1],
} as MapCapabilities;

describe('MapLayerPanel ramp control', () => {
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    }
  );

  afterEach(cleanup);

  it('offers Terrain and Viridis for the active suitability layer', () => {
    const onRampChange = vi.fn();
    render(
      <MapLayerPanel
        activeLayers={new Set([suitabilityId])}
        capabilities={capabilities}
        onBasemapChange={vi.fn()}
        onLayerChange={vi.fn()}
        onOpacityChange={vi.fn()}
        onRampChange={onRampChange}
        onTerrainToggle={vi.fn()}
        opacity={0.85}
        ramp="terrain"
        selectedBasemap={undefined}
        terrainEnabled={false}
      />
    );

    expect(screen.getByRole('radio', { name: 'Terrain' }).getAttribute('aria-checked')).toBe(
      'true'
    );
    fireEvent.click(screen.getByRole('radio', { name: 'Viridis' }));
    expect(onRampChange).toHaveBeenCalledWith('viridis');
  });
});
