import { suitabilityWindowFormat } from '@ecosuitability/contracts';
import type { RasterWorker } from '../raster/raster-worker-client';
import type { RasterRegion } from './exploration-geometry';

type RequestWindow = (path: string, options: RequestInit) => Promise<Response>;
export type LoadedWindow = { key: string; estimated: boolean };
type WindowEntry = { window: LoadedWindow; size: number };
type PendingWindow = {
  controller: AbortController;
  result: Promise<LoadedWindow>;
  readers: number;
};

type WindowStore = { entries: Map<string, WindowEntry>; bytes: number; budget: number };

// About 320 display tiles, which covers a 4K map at its smallest tile size. Summaries have their
// own budget so they cannot evict visible tiles. A store exceeds its budget only by the windows
// that are being added at that moment, which the browser's parallel request limit bounds.
const tileBudget = 80 * 1024 * 1024;

const summaryBudget = 8 * 1024 * 1024;

// A compressed response can expand past its content length, so the limit applies while reading.
async function readBounded(response: Response): Promise<ArrayBuffer> {
  const reader = response.body?.getReader();
  if (!reader) {
    throw new Error('Suitability scores are temporarily unavailable.');
  }
  const chunks: Uint8Array[] = [];
  let length = 0;
  for (let part = await reader.read(); !part.done; part = await reader.read()) {
    length += part.value.byteLength;
    if (length > suitabilityWindowFormat.maxBytes) {
      await reader.cancel();
      throw new Error('The raster window exceeded its limit.');
    }
    chunks.push(part.value);
  }
  const body = new Uint8Array(length);
  let offset = 0;
  for (const chunk of chunks) {
    body.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return body.buffer;
}

export function createSuitabilityWindowCache(
  analysisId: string,
  request: RequestWindow,
  worker: RasterWorker,
  sessionSignal: AbortSignal
) {
  const tiles: WindowStore = { entries: new Map(), bytes: 0, budget: tileBudget };
  const summaries: WindowStore = { entries: new Map(), bytes: 0, budget: summaryBudget };
  const pending = new Map<string, PendingWindow>();
  let sequence = 0;

  function forget(key: string): void {
    void worker.request('forget', { key }).catch(() => undefined);
  }

  async function read(key: string, store: WindowStore, signal: AbortSignal): Promise<LoadedWindow> {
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
    const buffer = await readBounded(response);
    const size = buffer.byteLength;
    signal.throwIfAborted();
    const workerKey = String(++sequence);
    const { estimated } = await worker.request('store', { key: workerKey, buffer }, [buffer]);
    if (signal.aborted) {
      forget(workerKey);
      signal.throwIfAborted();
    }
    const loaded = { key: workerKey, estimated };
    store.entries.set(key, { window: loaded, size });
    store.bytes += size;
    while (store.bytes > store.budget) {
      const oldest = store.entries.keys().next().value!;
      const entry = store.entries.get(oldest)!;
      store.bytes -= entry.size;
      store.entries.delete(oldest);
      forget(entry.window.key);
    }
    return loaded;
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
    const store = 'z' in parameters ? tiles : summaries;
    const entry = store.entries.get(key);
    if (entry) {
      store.entries.delete(key);
      store.entries.set(key, entry);
      return entry.window;
    }
    let operation = pending.get(key);
    if (!operation) {
      const controller = new AbortController();
      const result = read(key, store, AbortSignal.any([controller.signal, sessionSignal])).finally(
        () => {
          if (pending.get(key)?.controller === controller) {
            pending.delete(key);
          }
        }
      );
      operation = { controller, result, readers: 0 };
      pending.set(key, operation);
    }
    const current = operation;
    current.readers += 1;
    return new Promise<LoadedWindow>((resolve, reject) => {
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
        (loaded) => {
          if (finish()) {
            resolve(loaded);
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
