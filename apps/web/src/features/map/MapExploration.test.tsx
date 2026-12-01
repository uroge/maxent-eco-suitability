import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { Map as MapLibreMap } from 'maplibre-gl';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { MapExploration } from './MapExploration';
import { disposeMapResources } from './map-resources';

const publishedCutoff = 0.423987;
vi.stubGlobal(
  'ResizeObserver',
  class ResizeObserver {
    public observe(): void {}
    public unobserve(): void {}
    public disconnect(): void {}
  }
);

const mocks = vi.hoisted(() => ({
  json: vi.fn(),
  setMode: vi.fn(),
  start: vi.fn(),
  stop: vi.fn(),
  removeFeatures: vi.fn(),
  addFeatures: vi.fn().mockReturnValue([{ valid: true, id: 'area' }]),
  clear: vi.fn(),
}));

vi.mock('../analysis/api', () => ({
  analysisKeys: { overview: (id: string) => ['overview', id] },
  useAnalysisApi: () => ({ json: mocks.json }),
}));

vi.mock('./useSuitabilityExploration', async (original) => {
  const actual = await original<typeof import('./useSuitabilityExploration')>();
  return {
    ...actual,
    useSuitabilityExploration: () => ({ session: {}, footprint: null, unavailable: false }),
    useRasterSummary: (_session: unknown, footprint: unknown) => ({
      status: footprint ? 'ready' : 'loading',
      data: footprint ? { valid: 10, qualifying: 3, sum: 5, estimated: false } : undefined,
    }),
  };
});

vi.mock('./map-colors', () => ({ mapColor: () => '#2f6bff' }));

vi.mock('terra-draw', () => ({
  TerraDraw: class {
    public readonly setMode = mocks.setMode;
    public readonly start = mocks.start;
    public readonly stop = mocks.stop;
    public readonly addFeatures = mocks.addFeatures;
    public readonly removeFeatures = mocks.removeFeatures;
    public readonly clear = mocks.clear;
    public on(): void {}
  },
  TerraDrawPolygonMode: class {},
  TerraDrawSelectMode: class {},
  ValidateNotSelfIntersecting: () => ({ valid: true }),
}));

vi.mock('terra-draw-maplibre-gl-adapter', () => ({
  TerraDrawMapLibreGLAdapter: class {},
}));

function setup() {
  mocks.json.mockResolvedValue({
    overview: { metrics: { threshold: { threshold: publishedCutoff } } },
  });
  const map = {} as MapLibreMap;
  const query = new QueryClient();
  const create = (revision: number) => (
    <QueryClientProvider client={query}>
      <MapExploration
        analysisId="an_0123456789abcdef0123456789abcdef"
        bounds={[-10, -10, 10, 10]}
        mapRef={mapRef}
        drawingRef={drawingRef}
        ready
        styleRevision={revision}
      />
    </QueryClientProvider>
  );
  const mapRef = { current: map };
  const drawingRef = { current: false };
  const view = render(create(1));
  fireEvent.click(screen.getByRole('button', { name: 'Explore threshold' }));
  return { map, rerenderStyle: () => view.rerender(create(2)) };
}

describe('map exploration', () => {
  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  it('starts at the exact published cutoff, moves by keyboard, and restores the published cutoff', async () => {
    setup();
    const slider = await screen.findByRole('slider', { name: 'Exploratory suitability cutoff' });
    expect(slider.getAttribute('aria-valuenow')).toBe(String(publishedCutoff));
    fireEvent.keyDown(slider, { key: 'End' });
    expect(slider.getAttribute('aria-valuenow')).toBe('1');
    fireEvent.click(screen.getByRole('button', { name: 'Reset to published cutoff' }));
    expect(slider.getAttribute('aria-valuenow')).toBe(String(publishedCutoff));
  });

  it('creates, restores, edits, and clears a polygon through accessible controls', async () => {
    const { map, rerenderStyle } = setup();
    const coordinateButton = await screen.findByRole('button', { name: 'Enter coordinates' });
    await waitFor(() => expect((coordinateButton as HTMLButtonElement).disabled).toBe(false));
    fireEvent.click(coordinateButton);
    const coordinates = screen.getByLabelText('Longitude and latitude, one pair per line');
    fireEvent.change(coordinates, { target: { value: '0, 0\n2, 0\n1, 2' } });
    fireEvent.click(screen.getByRole('button', { name: 'Apply coordinates' }));
    expect(screen.getByText('Mean suitability')).toBeTruthy();
    disposeMapResources(map);
    expect(mocks.stop).toHaveBeenCalledOnce();
    rerenderStyle();
    await waitFor(() => expect(mocks.addFeatures).toHaveBeenCalledTimes(2));
    fireEvent.click(screen.getByRole('button', { name: 'Edit coordinates' }));
    const edited = screen.getByLabelText('Longitude and latitude, one pair per line');
    fireEvent.change(edited, { target: { value: '0, 0\n2, 0\n1, 3' } });
    fireEvent.click(screen.getByRole('button', { name: 'Apply coordinates' }));
    expect(mocks.removeFeatures).toHaveBeenCalledWith(['area']);
    fireEvent.click(screen.getByRole('button', { name: 'Clear area' }));
    expect(screen.queryByText('Mean suitability')).toBeNull();
  });
});
