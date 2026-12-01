import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createExplorationAreaStore } from './exploration-area';
import { ThresholdControls } from './ThresholdControls';

const { summary, workers, installOverlay, api, requestWindow } = vi.hoisted(() => ({
  summary: vi.fn(),
  workers: [] as { close: () => void }[],
  installOverlay: vi.fn(),
  ...(() => {
    const requestWindow = vi.fn();
    return { requestWindow, api: { request: requestWindow } };
  })(),
}));

vi.mock('../analysis/api', () => ({ useAnalysisApi: () => api }));

vi.mock('../raster/raster-worker-client', () => ({
  createRasterWorker: () => {
    const worker = {
      close: vi.fn(),
      request: async (operation: string) =>
        operation === 'summary' ? summary() : { estimated: false },
    };
    workers.push(worker);
    return worker;
  },
}));

vi.mock('./suitability-overlay', () => ({ installSuitabilityOverlay: installOverlay }));

vi.mock('./AreaSummary', () => ({
  AreaSummary: ({ onRetry }: { onRetry: () => void }) => (
    <button onClick={onRetry}>Retry area</button>
  ),
}));

vi.mock('./exploration-geometry', () => ({
  groundFootprint: () => ({
    regions: [
      { bounds: { west: 0, south: 0, east: 1, north: 1 }, polygon: new Float64Array([0, 0]) },
    ],
    estimated: false,
  }),
}));

const bounds: [number, number, number, number] = [-10, -10, 10, 10];

function setup() {
  const map = { on: vi.fn(), off: vi.fn() };
  const mapRef = { current: map as never };
  const drawingRef = { current: false };
  const areaStore = createExplorationAreaStore();
  return render(
    <ThresholdControls
      analysisId="an_0123456789abcdef0123456789abcdef"
      bounds={bounds}
      mapRef={mapRef}
      drawingRef={drawingRef}
      ready
      styleRevision={1}
      areaStore={areaStore}
      cutoff={0.5}
      onCutoffChange={vi.fn()}
      publishedCutoff={0.5}
    />
  );
}

describe('threshold controls recovery', () => {
  beforeEach(() => {
    vi.stubGlobal(
      'ResizeObserver',
      class {
        public observe(): void {}
        public unobserve(): void {}
        public disconnect(): void {}
      }
    );
    requestWindow.mockImplementation(
      async () =>
        new Response(new Uint8Array([1]), {
          headers: { 'content-type': 'application/octet-stream' },
        })
    );
    installOverlay.mockImplementation(async () => ({ dispose: vi.fn(), setCutoff: vi.fn() }));
  });

  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
    workers.length = 0;
  });

  it('recovers the overlay and summary when the user retries in the open panel', async () => {
    summary.mockRejectedValueOnce(new Error('The raster module could not be loaded.'));
    summary.mockResolvedValue({ valid: 4, qualifying: 1, sum: 2, estimated: false });
    setup();
    expect(await screen.findByText('Ground footprint summary unavailable.')).toBeTruthy();
    expect(workers).toHaveLength(1);
    fireEvent.click(screen.getByRole('button', { name: 'Retry exploration' }));
    expect(await screen.findByText(/25% of valid cells meet/)).toBeTruthy();
    expect(workers).toHaveLength(2);
    expect(workers[0]!.close).toHaveBeenCalledOnce();
    expect(installOverlay).toHaveBeenCalledTimes(2);
    expect(screen.queryByRole('button', { name: 'Retry exploration' })).toBeNull();
  });

  it('offers a retry when only overlay tiles fail', async () => {
    summary.mockResolvedValue({ valid: 4, qualifying: 1, sum: 2, estimated: false });
    setup();
    await waitFor(() => expect(installOverlay).toHaveBeenCalledOnce());
    await screen.findByText(/25% of valid cells meet/);
    act(() => (installOverlay.mock.calls[0]![6] as () => void)());
    expect(screen.getByText('Some overlay tiles are unavailable.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Retry exploration' }));
    await waitFor(() => expect(installOverlay).toHaveBeenCalledTimes(2));
    expect(screen.queryByText('Some overlay tiles are unavailable.')).toBeNull();
  });

  it('lets a failed area summary retry, and ignores errors from the replaced overlay', async () => {
    summary.mockResolvedValue({ valid: 4, qualifying: 1, sum: 2, estimated: false });
    setup();
    await waitFor(() => expect(installOverlay).toHaveBeenCalledOnce());
    fireEvent.click(screen.getByRole('button', { name: 'Retry area' }));
    await waitFor(() => expect(installOverlay).toHaveBeenCalledTimes(2));
    act(() => (installOverlay.mock.calls[0]![6] as () => void)());
    expect(screen.queryByText('Some overlay tiles are unavailable.')).toBeNull();
  });

  it('labels the overlay while it shows reduced-resolution scores', async () => {
    summary.mockResolvedValue({ valid: 4, qualifying: 1, sum: 2, estimated: false });
    setup();
    await waitFor(() => expect(installOverlay).toHaveBeenCalledOnce());
    const onEstimated = installOverlay.mock.calls[0]![7] as (estimated: boolean) => void;
    act(() => onEstimated(true));
    expect(screen.getByText(/Estimated overlay from reduced-resolution data/)).toBeTruthy();
    act(() => onEstimated(false));
    expect(screen.queryByText(/Estimated overlay/)).toBeNull();
  });

  it('cancels downloads and releases the worker and overlay when the panel closes', async () => {
    const dispose = vi.fn();
    installOverlay.mockImplementation(async () => ({ dispose, setCutoff: vi.fn() }));
    let signal: AbortSignal | undefined;
    requestWindow.mockImplementation(
      (_path: string, options: RequestInit) =>
        new Promise((_resolve, reject) => {
          signal = options.signal!;
          signal.addEventListener('abort', () => reject(signal!.reason));
        })
    );
    const { unmount } = setup();
    await waitFor(() => expect(signal).toBeDefined());
    await waitFor(() => expect(installOverlay).toHaveBeenCalledOnce());
    unmount();
    expect(signal!.aborted).toBe(true);
    expect(dispose).toHaveBeenCalledOnce();
    expect(workers[0]!.close).toHaveBeenCalledOnce();
  });

  it('removes an overlay that finishes installing after the panel closes', async () => {
    summary.mockResolvedValue({ valid: 4, qualifying: 1, sum: 2, estimated: false });
    const dispose = vi.fn();
    let finish: (layer: unknown) => void = () => undefined;
    installOverlay.mockReturnValue(
      new Promise((resolve) => {
        finish = resolve;
      })
    );
    const { unmount } = setup();
    await waitFor(() => expect(installOverlay).toHaveBeenCalledOnce());
    unmount();
    finish({ dispose, setCutoff: vi.fn() });
    await waitFor(() => expect(dispose).toHaveBeenCalledOnce());
  });
});
