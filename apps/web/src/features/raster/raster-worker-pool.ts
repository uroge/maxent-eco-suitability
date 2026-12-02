import { createRasterWorker, type RasterWorker } from './raster-worker-client';
import type { RasterOperations } from './raster-worker-protocol';

type PoolSlot = {
  worker: RasterWorker;
  pending: number;
};

const slots: PoolSlot[] = [];

// Two workers keep hashing and parsing off the main thread without competing with the page for
// every core.
const poolSize = (): number =>
  Math.max(1, Math.min(2, (globalThis.navigator?.hardwareConcurrency ?? 2) - 1));

const abortError = (): DOMException => new DOMException('The request was cancelled.', 'AbortError');

const availableSlot = (): PoolSlot => {
  for (let index = slots.length - 1; index >= 0; index -= 1) {
    if (slots[index].worker.closed()) {
      slots.splice(index, 1);
    }
  }
  const idle = slots.find((slot) => slot.pending === 0);
  if (idle) {
    return idle;
  }
  if (slots.length < poolSize()) {
    const slot = { worker: createRasterWorker(), pending: 0 };
    slots.push(slot);
    return slot;
  }
  return slots.reduce((least, slot) => (slot.pending < least.pending ? slot : least));
};

/**
 * Runs one raster worker operation on the least busy pooled worker. A worker that fails is
 * replaced on the next request. Cancelling stops waiting; the worker finishes in the background.
 */
export const requestFromPool = async <Operation extends keyof RasterOperations>(
  operation: Operation,
  input: RasterOperations[Operation]['input'],
  signal?: AbortSignal
): Promise<RasterOperations[Operation]['output']> => {
  if (typeof Worker === 'undefined') {
    throw new Error('Background workers are unavailable.');
  }
  if (signal?.aborted) {
    throw abortError();
  }
  const slot = availableSlot();
  slot.pending += 1;
  let cancel: (() => void) | undefined;
  try {
    return await Promise.race([
      slot.worker.request(operation, input),
      new Promise<never>((_, reject) => {
        cancel = () => reject(abortError());
        signal?.addEventListener('abort', cancel, { once: true });
      }),
    ]);
  } finally {
    slot.pending -= 1;
    if (cancel) {
      signal?.removeEventListener('abort', cancel);
    }
  }
};

export const closeRasterWorkerPool = (): void => {
  for (const slot of slots.splice(0)) {
    slot.worker.close();
  }
};
