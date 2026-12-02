import { act, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { MapCapabilities } from '@ecosuitability/contracts';
import { useMapControls } from './useMapControls';

const capabilities = {
  analysisId: 'an_0123456789abcdef0123456789abcdef',
  basemaps: [],
  layers: [
    {
      id: 'ar_00000000000000000000000000000004',
      label: 'Suitability',
      kind: 'suitability',
      dataType: 'raster',
      legend: [],
    },
  ],
  terrain: { available: false, layerId: null, unavailableReason: 'No DEM.' },
  bounds: [0, 0, 1, 1],
} as MapCapabilities;

describe('useMapControls ramp', () => {
  afterEach(() => window.sessionStorage.clear());

  it('switches suitability tiles to the chosen ramp and remembers it for the session', () => {
    const setTiles = vi.fn();
    const mapRef = { current: { getSource: () => ({ setTiles }) } as never };
    const { result } = renderHook(() => useMapControls(mapRef, capabilities));

    expect(result.current.state.ramp).toBe('terrain');
    act(() => result.current.setRamp('viridis'));

    expect(result.current.state.ramp).toBe('viridis');
    expect(setTiles).toHaveBeenCalledWith([
      expect.stringContaining(
        '/map/tiles/ar_00000000000000000000000000000004/{z}/{x}/{y}?ramp=viridis'
      ),
    ]);
    expect(window.sessionStorage.getItem('ecosuitability:map-ramp')).toBe('viridis');

    const again = renderHook(() => useMapControls(mapRef, capabilities));
    expect(again.result.current.state.ramp).toBe('viridis');
  });
});
