import { describe, expect, it, vi } from 'vitest';
import type { RasterWorker } from '../raster/raster-worker-client';
import { createSuitabilityWindowCache } from './suitability-window-cache';

const tile = { z: 2, x: 1, y: 2 };

describe('suitability window cache', () => {
  it('coalesces concurrent reads without cancelling the remaining reader', async () => {
    const worker = {
      request: vi.fn().mockResolvedValue({ estimated: false }),
    } as unknown as RasterWorker;
    let deliver: (response: Response) => void = () => undefined;
    const request = vi.fn<(path: string, options: RequestInit) => Promise<Response>>(
      () =>
        new Promise<Response>((resolve) => {
          deliver = resolve;
        })
    );
    const load = createSuitabilityWindowCache(
      'analysis',
      request,
      worker,
      new AbortController().signal
    );
    const first = new AbortController();
    const second = new AbortController();
    const abandoned = expect(load(tile, first.signal)).rejects.toMatchObject({
      name: 'AbortError',
    });
    const waiting = load(tile, second.signal);
    first.abort();
    await abandoned;
    expect(request).toHaveBeenCalledOnce();
    expect(request.mock.calls[0]?.[1].signal?.aborted).toBe(false);
    deliver(
      new Response(new Uint8Array([1]), {
        headers: { 'content-type': 'application/octet-stream' },
      })
    );
    const loaded = await waiting;
    expect(loaded.estimated).toBe(false);
    expect(await load(tile, second.signal)).toEqual(loaded);
    expect(request).toHaveBeenCalledOnce();
  });

  it('aborts the download when the last consumer leaves', async () => {
    const worker = { request: vi.fn() } as unknown as RasterWorker;
    const request = vi.fn(
      (_path: string, options: RequestInit) =>
        new Promise<Response>((_resolve, reject) => {
          options.signal?.addEventListener('abort', () => reject(options.signal?.reason), {
            once: true,
          });
        })
    );
    const read = new AbortController();
    const load = createSuitabilityWindowCache(
      'analysis',
      request,
      worker,
      new AbortController().signal
    );
    const abandoned = expect(load(tile, read.signal)).rejects.toMatchObject({ name: 'AbortError' });
    read.abort();
    await abandoned;
    expect(request.mock.calls[0]?.[1].signal?.aborted).toBe(true);
    expect(worker.request).not.toHaveBeenCalled();
  });

  const displayTileBytes = 16 + 256 * 256 * 4;

  function recordedCache(sizeOf: (path: string) => number) {
    const stored = new Map<string, number>();
    const usage = { peak: 0 };
    const worker = {
      request: vi.fn(async (operation: string, input: { key: string; buffer?: ArrayBuffer }) => {
        if (operation === 'store') {
          stored.set(input.key, input.buffer!.byteLength);
        } else {
          stored.delete(input.key);
        }
        usage.peak = Math.max(
          usage.peak,
          [...stored.values()].reduce((total, size) => total + size, 0)
        );
        return { estimated: false };
      }),
    } as unknown as RasterWorker;
    const request = vi.fn(
      async (path: string) =>
        new Response(new Uint8Array(sizeOf(path)), {
          headers: { 'content-type': 'application/octet-stream' },
        })
    );
    const load = createSuitabilityWindowCache(
      'analysis',
      request,
      worker,
      new AbortController().signal
    );
    return { load, request, usage };
  }

  it('reuses every display tile of a large view, even after many area summaries', async () => {
    const { load, request } = recordedCache((path) =>
      path.includes('west=') ? 1_310_736 : displayTileBytes
    );
    const signal = new AbortController().signal;
    const view = Array.from({ length: 286 }, (_, index) => ({ z: 12, x: index, y: 7 }));
    for (const visible of view) {
      await load(visible, signal);
    }
    for (let index = 0; index < 20; index += 1) {
      await load({ west: index, south: 0, east: index + 1, north: 1 }, signal);
    }
    request.mockClear();
    for (const visible of view) {
      await load(visible, signal);
    }
    expect(request).not.toHaveBeenCalled();
  });

  it('evicts the least recently used scores to stay within its memory limit', async () => {
    const { load, request, usage } = recordedCache(() => displayTileBytes);
    const signal = new AbortController().signal;
    for (let x = 0; x < 600; x += 1) {
      await load({ z: 12, x, y: 7 }, signal);
      await load({ z: 12, x: 0, y: 7 }, signal);
    }
    expect(usage.peak).toBeLessThanOrEqual(90 * 1024 * 1024);
    request.mockClear();
    await load({ z: 12, x: 0, y: 7 }, signal);
    await load({ z: 12, x: 599, y: 7 }, signal);
    expect(request).not.toHaveBeenCalled();
    await load({ z: 12, x: 1, y: 7 }, signal);
    expect(request).toHaveBeenCalledOnce();
  });

  it('stops reading a response whose decoded size exceeds the limit', async () => {
    const worker = { request: vi.fn() } as unknown as RasterWorker;
    const cancel = vi.fn();
    let pulls = 0;
    const body = new ReadableStream<Uint8Array>({
      pull(controller) {
        pulls += 1;
        controller.enqueue(new Uint8Array(1024 * 1024));
      },
      cancel,
    });
    const load = createSuitabilityWindowCache(
      'analysis',
      async () =>
        new Response(body, {
          headers: {
            'content-type': 'application/octet-stream',
            'content-encoding': 'gzip',
            'content-length': '5000',
          },
        }),
      worker,
      new AbortController().signal
    );
    await expect(load(tile, new AbortController().signal)).rejects.toThrow('exceeded its limit');
    expect(cancel).toHaveBeenCalled();
    expect(pulls).toBeLessThan(6);
    expect(worker.request).not.toHaveBeenCalled();
  });
});
