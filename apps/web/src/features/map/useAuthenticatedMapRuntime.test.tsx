import { act, cleanup, render, screen, waitFor } from '@testing-library/react';
import { useRef } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { MapCapabilities, SuitabilityRamp } from '@ecosuitability/contracts';
import { useAuthenticatedMapRuntime } from './useAuthenticatedMapRuntime';
import { registerMapResource } from './map-resources';

type Handler = (event?: unknown) => void;

const { handlers, instances } = vi.hoisted(() => ({
  handlers: new Map<string, (event?: unknown) => void>(),
  instances: [] as unknown[],
}));

vi.mock('maplibre-gl', () => ({
  setWorkerUrl: vi.fn(),
  Map: class {
    public constructor() {
      instances.push(this);
    }
    public getSource = vi.fn();
    public getLayer = vi.fn();
    public addSource = vi.fn();
    public addLayer = vi.fn();
    public fitBounds = vi.fn();
    public isStyleLoaded = vi.fn().mockReturnValue(false);
    public off = vi.fn();
    public once = vi.fn((event: string, handler: Handler) => handlers.set(event, handler));
    public on = vi.fn((event: string, handler: Handler) => handlers.set(event, handler));
    public remove = vi.fn();
    public resize = vi.fn();
    public triggerRepaint = vi.fn();
  },
}));

const capabilities: MapCapabilities = {
  analysisId: 'an_0123456789abcdef0123456789abcdef',
  basemaps: [],
  layers: [],
  terrain: { available: false, layerId: null, unavailableReason: null },
  bounds: [-10, -10, 10, 10],
};

const getToken = async () => 'token';

const Harness: React.FC = () => {
  const { containerRef, state } = useAuthenticatedMapRuntime({
    activeLayersRef: useRef(new Set<string>()),
    analysisId: capabilities.analysisId,
    capabilities,
    fitPadding: 0,
    getToken,
    inspection: false,
    interactive: false,
    mapRef: useRef(null),
    navigationControls: false,
    opacityRef: useRef(1),
    rampRef: useRef<SuitabilityRamp>('terrain'),
    terrainRef: useRef(false),
  });
  return (
    <div ref={containerRef}>
      <output aria-label="status">{state.status}</output>
      <output aria-label="revision">{state.styleRevision}</output>
      <output aria-label="error">{state.error ?? ''}</output>
      <output aria-label="warning">{state.warning ?? ''}</output>
    </div>
  );
};

const text = (label: string) => screen.getByLabelText(label).textContent;

const emit = (event: string, value?: unknown) => act(() => handlers.get(event)!(value));

const tileError = { error: new Error('Too Many Requests'), tile: {} };

async function renderMap() {
  render(<Harness />);
  await waitFor(() => expect(handlers.has('error')).toBe(true));
}

async function renderReadyMap() {
  await renderMap();
  emit('style.load');
  await waitFor(() => expect(text('status')).toBe('ready'));
}

describe('authenticated map runtime errors', () => {
  beforeEach(() => {
    vi.stubGlobal(
      'ResizeObserver',
      class {
        public observe(): void {}
        public disconnect(): void {}
      }
    );
  });

  afterEach(() => {
    vi.useRealTimers();
    cleanup();
    handlers.clear();
    instances.length = 0;
  });

  it('keeps the map and its resources usable after a tile failure, then retires the warning', async () => {
    await renderReadyMap();
    const dispose = vi.fn();
    registerMapResource(instances[0] as never, dispose);
    vi.useFakeTimers();
    emit('error', tileError);
    expect(text('status')).toBe('ready');
    expect(text('revision')).toBe('1');
    expect(text('warning')).toContain('Too Many Requests');
    expect(dispose).not.toHaveBeenCalled();

    act(() => vi.advanceTimersByTime(9_000));
    emit('error', tileError);
    act(() => vi.advanceTimersByTime(9_000));
    expect(text('warning')).toContain('Too Many Requests');
    act(() => vi.advanceTimersByTime(1_000));
    expect(text('warning')).toBe('');
    expect(text('status')).toBe('ready');
  });

  it('keeps reporting a failure that is not limited to one tile', async () => {
    await renderReadyMap();
    vi.useFakeTimers();
    emit('error', { error: new Error('Worker failed to load.') });
    emit('error', tileError);
    act(() => vi.advanceTimersByTime(60_000));
    expect(text('status')).toBe('ready');
    expect(text('warning')).toContain('Worker failed to load.');
  });

  it('reports a failure before the first style loads as fatal', async () => {
    await renderMap();
    emit('error', { error: new Error('Style unavailable') });
    expect(text('status')).toBe('error');
    expect(text('error')).toContain('Style unavailable');
    expect(text('warning')).toBe('');
  });

  it('reports a tile failure while a style is loading without making it fatal', async () => {
    await renderMap();
    emit('error', tileError);
    expect(text('status')).toBe('loading');
    emit('style.load');
    await waitFor(() => expect(text('status')).toBe('ready'));
    expect(text('warning')).toContain('Too Many Requests');
  });
});
