import { suitabilityWindowFormat } from '@ecosuitability/contracts';
import type { RasterWorker } from '../raster/raster-worker-client';
import type { RasterRegion } from './exploration-geometry';

type RequestWindow = (path: string, options: RequestInit) => Promise<Response>;
type WindowEntry = { workerKey: string; size: number };
type PendingWindow = { controller: AbortController; result: Promise<string>; readers: number };

const cacheBudget = 16 * 1024 * 1024;

export function createSuitabilityWindowCache(
  analysisId: string,
  request: RequestWindow,
  worker: RasterWorker,
  sessionSignal: AbortSignal
) {
  const entries = new Map<string, WindowEntry>();
  const pending = new Map<string, PendingWindow>();
  let bytes = 0;
  let sequence = 0;

  function forget(key: string): void {
    void worker.request('forget', { key }).catch(() => undefined);
  }

  async function read(key: string, signal: AbortSignal): Promise<string> {
    const response = await request(`/v1/analyses/${analysisId}/map/suitability-window?${key}`, {
      signal,
      cache: 'no-store',
    });
    if (
      !response.ok ||
      response.headers.get('content-type') !== suitabilityWindowFormat.mediaType
    ) {
      throw new Error('Suitability scores are temporarily unavailable.');
    }
    const length = Number(response.headers.get('content-length'));
    if (length > suitabilityWindowFormat.maxBytes) {
      await response.body?.cancel();
      throw new Error('The raster window exceeded its limit.');
    }
    const buffer = await response.arrayBuffer();
    const size = buffer.byteLength;
    if (size > suitabilityWindowFormat.maxBytes) {
      throw new Error('The raster window exceeded its limit.');
    }
    signal.throwIfAborted();
    const workerKey = String(++sequence);
    await worker.request('store', { key: workerKey, buffer }, [buffer]);
    if (signal.aborted) {
      forget(workerKey);
      signal.throwIfAborted();
    }
    entries.set(key, { workerKey, size });
    bytes += size;
    while (bytes > cacheBudget) {
      const oldest = entries.keys().next().value!;
      const entry = entries.get(oldest)!;
      bytes -= entry.size;
      entries.delete(oldest);
      forget(entry.workerKey);
    }
    return workerKey;
  }

  return async (
    parameters: RasterRegion['bounds'] | { z: number; x: number; y: number },
    signal: AbortSignal
  ) => {
    signal.throwIfAborted();
    sessionSignal.throwIfAborted();
    const key = new URLSearchParams(
      Object.entries(parameters).map(([name, value]) => [name, String(value)])
    ).toString();
    const entry = entries.get(key);
    if (entry) {
      entries.delete(key);
      entries.set(key, entry);
      return entry.workerKey;
    }
    let operation = pending.get(key);
    if (!operation) {
      const controller = new AbortController();
      const result = read(key, AbortSignal.any([controller.signal, sessionSignal])).finally(() => {
        if (pending.get(key)?.controller === controller) {
          pending.delete(key);
        }
      });
      operation = { controller, result, readers: 0 };
      pending.set(key, operation);
    }
    const current = operation;
    current.readers += 1;
    return new Promise<string>((resolve, reject) => {
      let finished = false;
      function finish() {
        if (finished) {
          return false;
        }
        finished = true;
        signal.removeEventListener('abort', abort);
        current.readers -= 1;
        return true;
      }
      function abort() {
        if (finish()) {
          reject(signal.reason);
          if (current.readers === 0 && pending.get(key) === current) {
            pending.delete(key);
            current.controller.abort();
          }
        }
      }
      signal.addEventListener('abort', abort, { once: true });
      void current.result.then(
        (key) => {
          if (finish()) {
            resolve(key);
          }
        },
        (error) => {
          if (finish()) {
            reject(error);
          }
        }
      );
      if (signal.aborted) {
        abort();
      }
    });
  };
}
