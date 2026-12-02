import type { RasterOperations, RasterReply, RasterRequest } from './raster-worker-protocol';

export function createRasterWorker() {
  const worker = new Worker(new URL('./raster.worker.ts', import.meta.url), { type: 'module' });
  const pending = new Map<
    number,
    { resolve: (result: unknown) => void; reject: (error: Error) => void }
  >();
  let sequence = 0;
  let failure: Error | undefined;

  function close(error = new Error('Raster processing ended.')) {
    failure = error;
    worker.terminate();
    for (const request of pending.values()) {
      request.reject(error);
    }
    pending.clear();
  }

  worker.onmessage = ({ data }: MessageEvent<RasterReply>) => {
    const request = pending.get(data.id);
    pending.delete(data.id);
    if ('error' in data) {
      request?.reject(new Error(data.error));
    } else {
      request?.resolve(data.result);
    }
  };
  worker.onerror = () => close(new Error('The raster worker could not be started.'));
  worker.onmessageerror = () => close(new Error('The raster worker returned an invalid reply.'));

  return {
    close,
    closed: () => failure !== undefined,
    request<Operation extends keyof RasterOperations>(
      operation: Operation,
      input: RasterOperations[Operation]['input'],
      transfer: Transferable[] = []
    ): Promise<RasterOperations[Operation]['output']> {
      if (failure) {
        return Promise.reject(failure);
      }
      const id = ++sequence;
      return new Promise((resolve, reject) => {
        pending.set(id, {
          resolve: (result) => resolve(result as RasterOperations[Operation]['output']),
          reject,
        });
        try {
          worker.postMessage({ ...input, operation, id } as RasterRequest, transfer);
        } catch (error) {
          pending.delete(id);
          reject(error);
        }
      });
    },
  };
}

export type RasterWorker = ReturnType<typeof createRasterWorker>;
