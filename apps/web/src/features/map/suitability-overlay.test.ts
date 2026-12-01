import type { Map as MapLibreMap } from 'maplibre-gl';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { installSuitabilityOverlay } from './suitability-overlay';

type Protocol = (
  request: { url: string },
  abort: AbortController
) => Promise<{ data: ArrayBuffer }>;

const { protocols } = vi.hoisted(() => ({ protocols: new Map<string, unknown>() }));

vi.mock('maplibre-gl', () => ({
  addProtocol: (scheme: string, load: unknown) => protocols.set(scheme, load),
  removeProtocol: (scheme: string) => protocols.delete(scheme),
}));

vi.mock('./map-colors', () => ({ mapColor: () => '#0a141e' }));

const png = new ArrayBuffer(8);

async function setup(options: { estimated?: (z: number) => boolean } = {}) {
  const sources = new Map<string, { tiles: string[] }>();
  const layers = new Set<string>();
  const listeners = new Map<string, () => void>();
  const view = { zoom: 5, pitch: 0 };
  const setTiles = vi.fn();
  const map = {
    getStyle: () => ({ layers: [] }),
    addSource: (id: string, source: { tiles: string[] }) => sources.set(id, source),
    addLayer: (layer: { id: string }) => layers.add(layer.id),
    getLayer: (id: string) => layers.has(id),
    getSource: (id: string) => (sources.has(id) ? { setTiles } : undefined),
    removeLayer: (id: string) => layers.delete(id),
    removeSource: (id: string) => sources.delete(id),
    getZoom: () => view.zoom,
    getPitch: () => view.pitch,
    on: (event: string, listener: () => void) => listeners.set(event, listener),
    off: (event: string) => listeners.delete(event),
  };
  const loadWindow = vi.fn(async (tile: { z: number }) => ({
    key: 'window',
    estimated: options.estimated?.(tile.z) ?? false,
  }));
  const request = vi.fn().mockResolvedValue(png);
  const onError = vi.fn();
  const controller = new AbortController();
  const onEstimated = vi.fn();
  const overlay = await installSuitabilityOverlay(
    map as unknown as MapLibreMap,
    [-10, -10, 10, 10],
    0.5,
    loadWindow as never,
    { request } as never,
    controller.signal,
    onError,
    onEstimated
  );
  const template = [...sources.values()][0]!.tiles[0]!;
  const load = (z: number, abort = new AbortController()) => {
    const url = template.replace('{z}', String(z)).replace('{x}', '0').replace('{y}', '0');
    return (protocols.get(url.split('://')[0]!) as Protocol)({ url }, abort);
  };
  const move = (zoom: number, pitch = 0) => {
    Object.assign(view, { zoom, pitch });
    listeners.get('moveend')!();
  };
  return {
    overlay,
    load,
    move,
    onEstimated,
    layers,
    sources,
    listeners,
    setTiles,
    request,
    onError,
    controller,
  };
}

describe('suitability overlay resolution', () => {
  beforeEach(() => {
    protocols.clear();
  });

  it('reports estimated tiles only while the view draws their zoom', async () => {
    const { load, move, onEstimated } = await setup({ estimated: (z) => z <= 6 });
    await load(6);
    expect(onEstimated).toHaveBeenLastCalledWith(true);
    move(9);
    await load(10);
    expect(onEstimated).toHaveBeenLastCalledWith(false);
    move(5);
    expect(onEstimated).toHaveBeenLastCalledWith(true);
  });

  it('reports distant estimated tiles in a pitched view', async () => {
    const { load, move, onEstimated } = await setup({ estimated: (z) => z <= 6 });
    await load(6);
    move(9, 55);
    expect(onEstimated).toHaveBeenLastCalledWith(true);
  });

  it('packs the overlay color as translucent RGBA bytes', async () => {
    const { load, request } = await setup();
    await load(6);
    const { color } = request.mock.calls[0]![1] as { color: number };
    expect([...new Uint8Array(Uint32Array.of(color).buffer)]).toEqual([10, 20, 30, 180]);
  });

  it('draws each tile for the cutoff in its URL and changes tiles only for a new cutoff', async () => {
    const { overlay, load, layers, sources, setTiles, request } = await setup();
    expect([...layers]).toEqual(['exploratory-suitability']);
    expect([...sources.keys()]).toEqual(['exploratory-suitability']);
    expect((await load(6)).data).toBe(png);
    expect(request).toHaveBeenCalledWith('mask', expect.objectContaining({ cutoff: 0.5 }));
    overlay.setCutoff(0.5);
    expect(setTiles).not.toHaveBeenCalled();
    overlay.setCutoff(0.75);
    expect(setTiles).toHaveBeenCalledOnce();
    expect(setTiles.mock.calls[0]![0][0]).toContain('cutoff=0.75');
  });

  it('reports a failed tile and draws it empty', async () => {
    const { load, request, onError } = await setup();
    request.mockRejectedValueOnce(new Error('unavailable'));
    const { data } = await load(6);
    expect([...new Uint8Array(data).slice(1, 4)]).toEqual([0x50, 0x4e, 0x47]);
    expect(onError).toHaveBeenCalledOnce();
  });

  it('cancels quietly when the tile or the whole overlay is aborted', async () => {
    const { load, onError, controller } = await setup();
    const abort = new AbortController();
    const cancelled = load(6, abort);
    abort.abort();
    await expect(cancelled).rejects.toMatchObject({ name: 'AbortError' });
    const pending = load(6);
    controller.abort();
    await expect(pending).rejects.toMatchObject({ name: 'AbortError' });
    expect(onError).not.toHaveBeenCalled();
  });

  it('removes its layer, source, protocol, and listener when disposed', async () => {
    const { overlay, layers, sources, listeners } = await setup();
    expect(protocols.size).toBe(1);
    overlay.dispose();
    expect(layers.size + sources.size + protocols.size + listeners.size).toBe(0);
    overlay.dispose();
  });
});
