import { describe, expect, it, vi } from 'vitest';
import type { RasterWorker } from '../raster/raster-worker-client';
import { createSuitabilityWindowCache } from './suitability-window-cache';

const tile = { z: 2, x: 1, y: 2 };

describe('suitability window cache', () => {
  it('coalesces concurrent reads without cancelling the remaining reader', async () => {
    const worker = { request: vi.fn().mockResolvedValue(null) } as unknown as RasterWorker;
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
    const workerKey = await waiting;
    expect(await load(tile, second.signal)).toBe(workerKey);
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
});
