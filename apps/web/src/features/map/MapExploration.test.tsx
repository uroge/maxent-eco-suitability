import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { Map as MapLibreMap } from 'maplibre-gl';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { MapExploration } from './MapExploration';
import { disposeMapResources } from './map-resources';

const publishedCutoff = 0.423987;

const firstAnalysis = 'an_0123456789abcdef0123456789abcdef';

const secondAnalysis = 'an_1123456789abcdef0123456789abcdef';

const coordinateLabel = 'Longitude and latitude, one pair per line';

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
  selectFeature: vi.fn(),
  getMode: vi.fn().mockReturnValue('static'),
  getSnapshot: vi.fn().mockReturnValue([]),
  getSnapshotFeature: vi.fn(),
}));

vi.mock('../analysis/api', () => ({
  analysisKeys: { overview: (id: string) => ['overview', id] },
  useAnalysisApi: () => ({ json: mocks.json }),
}));

vi.mock('./useSuitabilityExploration', async (original) => {
  const actual = await original<typeof import('./useSuitabilityExploration')>();
  return {
    ...actual,
    useSuitabilityExploration: () => ({
      session: {},
      footprint: null,
      unavailable: false,
      retry: vi.fn(),
    }),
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
    public readonly selectFeature = mocks.selectFeature;
    public readonly getMode = mocks.getMode;
    public readonly getSnapshot = mocks.getSnapshot;
    public readonly getSnapshotFeature = mocks.getSnapshotFeature;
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
  const map = { getStyle: () => ({ layers: [] }) } as unknown as MapLibreMap;
  const query = new QueryClient();
  const create = (revision: number, analysisId = firstAnalysis) => (
    <QueryClientProvider client={query}>
      <MapExploration
        key={analysisId}
        analysisId={analysisId}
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
  return {
    map,
    drawingRef,
    rerenderStyle: () => view.rerender(create(2)),
    switchAnalysis: () => view.rerender(create(1, secondAnalysis)),
  };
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

  const togglePanel = () =>
    fireEvent.click(screen.getByRole('button', { name: 'Explore threshold' }));

  const enabledButton = async (name: string) => {
    const button = await screen.findByRole('button', { name });
    await waitFor(() => expect((button as HTMLButtonElement).disabled).toBe(false));
    return button;
  };

  async function applyTriangle() {
    fireEvent.click(await enabledButton('Enter coordinates'));
    fireEvent.change(screen.getByLabelText(coordinateLabel), {
      target: { value: '0, 0\n2, 0\n1, 2' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Apply coordinates' }));
  }

  const sketch = {
    id: 'sketch',
    type: 'Feature',
    geometry: {
      type: 'Polygon',
      coordinates: [
        [
          [5, 6],
          [7, 8],
          [9, 9],
          [5, 6],
        ],
      ],
    },
    properties: { mode: 'polygon', currentlyDrawing: true, committedCoordinateCount: 2 },
  };

  it('restores the cutoff and completed area when the panel reopens', async () => {
    const { switchAnalysis } = setup();
    fireEvent.keyDown(
      await screen.findByRole('slider', { name: 'Exploratory suitability cutoff' }),
      { key: 'End' }
    );
    await applyTriangle();
    togglePanel();
    expect(screen.queryByText('Mean suitability')).toBeNull();
    mocks.addFeatures.mockClear();
    togglePanel();
    const slider = await screen.findByRole('slider', { name: 'Exploratory suitability cutoff' });
    expect(slider.getAttribute('aria-valuenow')).toBe('1');
    expect(screen.getByText('Mean suitability')).toBeTruthy();
    await waitFor(() =>
      expect(mocks.addFeatures).toHaveBeenCalledWith([expect.objectContaining({ id: 'area' })])
    );

    switchAnalysis();
    togglePanel();
    const next = await screen.findByRole('slider', { name: 'Exploratory suitability cutoff' });
    expect(next.getAttribute('aria-valuenow')).toBe(String(publishedCutoff));
    expect(screen.queryByText('Mean suitability')).toBeNull();
  });

  it('keeps an unfinished sketch as coordinates when the basemap changes', async () => {
    const { map, drawingRef, rerenderStyle } = setup();
    fireEvent.click(await enabledButton('Draw area'));
    expect(drawingRef.current).toBe(true);
    mocks.getMode.mockReturnValueOnce('polygon');
    mocks.getSnapshot.mockReturnValueOnce([sketch]);
    act(() => disposeMapResources(map));
    expect(drawingRef.current).toBe(false);
    rerenderStyle();
    const field = await screen.findByLabelText<HTMLTextAreaElement>(coordinateLabel);
    expect(field.value).toBe('5, 6\n7, 8');
  });

  it('keeps an unfinished sketch and resumes map inspection when the panel closes', async () => {
    const { drawingRef } = setup();
    fireEvent.click(await enabledButton('Draw area'));
    mocks.getMode.mockReturnValueOnce('polygon');
    mocks.getSnapshot.mockReturnValueOnce([sketch]);
    togglePanel();
    expect(drawingRef.current).toBe(false);
    togglePanel();
    const field = await screen.findByLabelText<HTMLTextAreaElement>(coordinateLabel);
    expect(field.value).toBe('5, 6\n7, 8');
  });

  it('keeps unfinished edits to an area when the basemap changes', async () => {
    const { map, rerenderStyle } = setup();
    await applyTriangle();
    fireEvent.click(await enabledButton('Edit area'));
    const edited = {
      id: 'area',
      type: 'Feature',
      geometry: {
        type: 'Polygon',
        coordinates: [
          [
            [0, 0],
            [4, 0],
            [1, 5],
            [0, 0],
          ],
        ],
      },
      properties: { mode: 'polygon', selected: true },
    };
    mocks.getMode.mockReturnValueOnce('select');
    mocks.getSnapshotFeature.mockReturnValueOnce(edited);
    mocks.addFeatures.mockClear();
    act(() => disposeMapResources(map));
    rerenderStyle();
    await waitFor(() =>
      expect(mocks.addFeatures).toHaveBeenCalledWith([
        expect.objectContaining({ geometry: edited.geometry, properties: { mode: 'polygon' } }),
      ])
    );
  });
});
