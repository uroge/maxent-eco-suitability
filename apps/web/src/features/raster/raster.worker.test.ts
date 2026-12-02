import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { RasterReply, RasterRequest } from './raster-worker-protocol';

const { loadRasterWasm } = vi.hoisted(() => ({ loadRasterWasm: vi.fn() }));

vi.mock('./raster-wasm', () => ({ loadRasterWasm }));

const png = new ArrayBuffer(4);

const replies: RasterReply[] = [];

const originalPostMessage = globalThis.postMessage;

function send(message: RasterRequest): void {
  globalThis.onmessage!.call(window, { data: message } as MessageEvent<RasterRequest>);
}

const reply = (id: number) =>
  vi.waitFor(() => {
    const found = replies.find((candidate) => candidate.id === id);
    expect(found).toBeDefined();
    return found!;
  });

const mask = (id: number): RasterRequest => ({
  id,
  operation: 'mask',
  key: 'tile',
  cutoff: 0.5,
  color: 1,
});

describe('raster worker module loading', () => {
  beforeEach(async () => {
    vi.resetModules();
    loadRasterWasm.mockReset();
    replies.length = 0;
    globalThis.postMessage = ((message: RasterReply) => {
      replies.push(message);
    }) as typeof globalThis.postMessage;
    await import('./raster.worker');
    const buffer = new ArrayBuffer(16 + 256 * 256 * 4);
    const header = new DataView(buffer);
    header.setUint32(0, 0x31525345, true);
    header.setUint32(4, 256, true);
    header.setUint32(8, 256, true);
    send({ id: 0, operation: 'store', key: 'tile', buffer });
    await reply(0);
  });

  afterEach(() => {
    globalThis.postMessage = originalPostMessage;
    globalThis.onmessage = null;
  });

  it('loads the module again after a failed load and then reuses it', async () => {
    loadRasterWasm.mockRejectedValueOnce(new Error('offline'));
    loadRasterWasm.mockResolvedValue({ mask: () => png });
    send(mask(1));
    expect(await reply(1)).toEqual({ id: 1, error: 'offline' });
    send(mask(2));
    expect(await reply(2)).toEqual({ id: 2, result: png });
    send(mask(3));
    expect(await reply(3)).toEqual({ id: 3, result: png });
    expect(loadRasterWasm).toHaveBeenCalledTimes(2);
  });

  it('shares one load between concurrent operations', async () => {
    loadRasterWasm.mockResolvedValue({ mask: () => png });
    send(mask(1));
    send(mask(2));
    await reply(1);
    await reply(2);
    expect(loadRasterWasm).toHaveBeenCalledOnce();
  });

  it('hashes a file without loading the raster module', async () => {
    send({ id: 4, operation: 'hash', file: new File(['abc'], 'abc.txt') });
    expect(await reply(4)).toEqual({
      id: 4,
      result: 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad',
    });
    expect(loadRasterWasm).not.toHaveBeenCalled();
  });
});
