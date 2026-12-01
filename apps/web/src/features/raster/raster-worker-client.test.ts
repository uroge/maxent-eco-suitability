import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createRasterWorker } from './raster-worker-client';

const workers: FakeWorker[] = [];

class FakeWorker {
  public onmessage?: (event: { data: unknown }) => void;
  public onerror?: () => void;
  public onmessageerror?: () => void;
  public readonly postMessage = vi.fn();
  public readonly terminate = vi.fn();
  public constructor() {
    workers.push(this);
  }
}

function setup() {
  const client = createRasterWorker();
  return { client, worker: workers.at(-1)! };
}

const mask = { key: 'tile', cutoff: 0.5, color: 1 };

describe('raster worker client', () => {
  beforeEach(() => {
    vi.stubGlobal('Worker', FakeWorker);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    workers.length = 0;
  });

  it('matches replies to requests that finish out of order', async () => {
    const { client, worker } = setup();
    const first = client.request('mask', mask);
    const second = client.request('mask', mask);
    const [firstId, secondId] = worker.postMessage.mock.calls.map(([message]) => message.id);
    const late = new ArrayBuffer(1);
    const early = new ArrayBuffer(2);
    worker.onmessage!({ data: { id: secondId, result: early } });
    worker.onmessage!({ data: { id: firstId, result: late } });
    await expect(first).resolves.toBe(late);
    await expect(second).resolves.toBe(early);
  });

  it('rejects only the request that the worker failed', async () => {
    const { client, worker } = setup();
    const failed = client.request('mask', mask);
    const pending = client.request('forget', { key: 'tile' });
    worker.onmessage!({ data: { id: 1, error: 'This raster window is unavailable.' } });
    worker.onmessage!({ data: { id: 2, result: null } });
    await expect(failed).rejects.toThrow('This raster window is unavailable.');
    await expect(pending).resolves.toBeNull();
  });

  it.each([
    ['onerror', 'could not be started'],
    ['onmessageerror', 'invalid reply'],
  ] as const)('rejects current and later requests after %s', async (event, message) => {
    const { client, worker } = setup();
    const pending = client.request('mask', mask);
    worker[event]!();
    await expect(pending).rejects.toThrow(message);
    await expect(client.request('mask', mask)).rejects.toThrow(message);
    expect(worker.terminate).toHaveBeenCalledOnce();
    expect(worker.postMessage).toHaveBeenCalledOnce();
  });

  it('rejects pending requests when it is closed', async () => {
    const { client, worker } = setup();
    const pending = client.request('mask', mask);
    client.close();
    await expect(pending).rejects.toThrow('Raster processing ended.');
    expect(worker.terminate).toHaveBeenCalledOnce();
  });

  it('rejects a request that cannot be sent', async () => {
    const { client, worker } = setup();
    worker.postMessage.mockImplementation(() => {
      throw new Error('could not be cloned');
    });
    await expect(client.request('mask', mask)).rejects.toThrow('could not be cloned');
  });
});
