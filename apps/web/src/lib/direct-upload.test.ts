import { afterEach, describe, expect, it, vi } from 'vitest';
import { closeRasterWorkerPool } from '../features/raster/raster-worker-pool';
import type { ApiClient } from './direct-upload';
import { createLimiter, hashFile, retryAfterMilliseconds, uploadDataset } from './direct-upload';
import { setFileDerivation } from './upload-derivations';

type XhrResponse = {
  status: number;
  etag?: string;
  retryAfter?: string;
  pending?: boolean;
};

type XhrRequest = {
  url: string;
  complete: () => void;
};

const defaultResponse: XhrResponse = { status: 200, etag: '"etag"' };

const createXhrHarness = (responses: XhrResponse[] = []) => {
  let active = 0;
  let maximumActive = 0;
  const requests: XhrRequest[] = [];

  class FakeXmlHttpRequest {
    public static harness = { active, maximumActive, requests };

    public readonly upload = {
      onprogress: null as ((event: ProgressEvent<EventTarget>) => void) | null,
    };

    public onload: (() => void) | null = null;

    public onerror: (() => void) | null = null;

    public onabort: (() => void) | null = null;

    public status = 0;

    private response: XhrResponse = defaultResponse;

    private url = '';

    public open(_method: string, url: string): void {
      this.url = url;
    }

    public setRequestHeader(): void {}

    public getResponseHeader(name: string): string | null {
      if (name.toLowerCase() === 'retry-after') {
        return this.response.retryAfter ?? null;
      }
      return name.toLowerCase() === 'etag' ? (this.response.etag ?? null) : null;
    }

    public send(body: Blob): void {
      this.response = responses.shift() ?? defaultResponse;
      active += 1;
      maximumActive = Math.max(maximumActive, active);
      FakeXmlHttpRequest.harness.active = active;
      this.upload.onprogress?.({
        lengthComputable: true,
        loaded: body.size,
      } as ProgressEvent<EventTarget>);
      FakeXmlHttpRequest.harness.maximumActive = maximumActive;
      const complete = (): void => {
        active -= 1;
        FakeXmlHttpRequest.harness.active = active;
        this.status = this.response.status;
        this.onload?.();
      };
      requests.push({ url: this.url, complete });
      if (!this.response.pending) {
        queueMicrotask(complete);
      }
    }

    public abort(): void {
      active = Math.max(0, active - 1);
      FakeXmlHttpRequest.harness.active = active;
      this.onabort?.();
    }
  }

  vi.stubGlobal('XMLHttpRequest', FakeXmlHttpRequest);
  return FakeXmlHttpRequest.harness;
};

const createApi = (file: {
  multipart: boolean;
  status?: 'pending' | 'completed' | 'aborted';
  uploadUrl: string | null;
  partSizeBytes: number | null;
}) => {
  const request = vi.fn(async (path: string, options?: RequestInit) => {
    if (path.endsWith('/upload-datasets') && options?.method === 'POST') {
      return Response.json(
        { dataset: { id: 'ds_0123456789abcdef0123456789abcdef' } },
        { status: 201 }
      );
    }

    if (path.endsWith('/files') && options?.method === 'POST') {
      return Response.json({
        file: {
          id: 'up_0123456789abcdef0123456789abcdef',
          status: 'pending',
          ...file,
        },
      });
    }

    if (path.endsWith('/parts')) {
      const { partNumbers } = JSON.parse(String(options?.body)) as { partNumbers: number[] };
      return Response.json({
        parts: partNumbers.map((partNumber) => ({
          partNumber,
          url: `https://storage.test/part-${partNumber}`,
        })),
      });
    }

    if (path.endsWith('/url')) {
      return Response.json({ uploadUrl: 'https://storage.test/refreshed' });
    }

    if (path.endsWith('/complete') && options?.method === 'POST') {
      return Response.json({ dataset: { id: 'ds_0123456789abcdef0123456789abcdef' } });
    }

    return new Response(null, { status: 204 });
  });

  return { request } satisfies ApiClient;
};

const fakeFile = (name: string, size: number): File =>
  ({
    name,
    size,
    type: 'text/plain',
    slice: () => new Blob(['x']),
  }) as File;

const upload = (
  api: ApiClient,
  file: File,
  options: Partial<Parameters<typeof uploadDataset>[5]> = {}
) =>
  uploadDataset(api, 'an_0123456789abcdef0123456789abcdef', 'occurrence', 'csv', [{ file }], {
    idempotencyKey: 'upload-key-123',
    ...options,
  });

// Give native hashing time to finish while draining any scheduled retry delays.
const advanceUntilSettled = async <T>(operation: Promise<T>): Promise<T> => {
  let settled = false;
  const observed = operation.finally(() => {
    settled = true;
  });
  observed.catch(() => undefined);
  await vi.waitUntil(
    async () => {
      await vi.runOnlyPendingTimersAsync();
      return settled;
    },
    { interval: 10 }
  );
  return observed;
};

afterEach(() => {
  closeRasterWorkerPool();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe('uploadDataset', () => {
  it('preserves a structured API error from upload initialization', async () => {
    const api = {
      request: vi.fn().mockResolvedValue(
        Response.json(
          {
            error: {
              version: '1',
              code: 'VALIDATION_FAILED',
              message: 'The selected file exceeds the upload limit.',
              requestId: 'req_upload_limit',
              details: null,
            },
          },
          { status: 413 }
        )
      ),
    } satisfies ApiClient;

    await expect(upload(api, fakeFile('occurrences.csv', 10))).rejects.toMatchObject({
      status: 413,
      code: 'VALIDATION_FAILED',
      message: 'The selected file exceeds the upload limit.',
    });
  });

  it('uses a safe fallback for a malformed API error', async () => {
    const api = {
      request: vi.fn().mockResolvedValue(new Response('upstream failure', { status: 502 })),
    } satisfies ApiClient;

    await expect(upload(api, fakeFile('occurrences.csv', 10))).rejects.toMatchObject({
      status: 502,
      code: 'INVALID_RESPONSE',
      message: 'The service could not complete the request.',
    });
  });

  it('reports aggregate progress for a direct upload', async () => {
    const progress = vi.fn();
    createXhrHarness();

    await upload(
      createApi({
        multipart: false,
        uploadUrl: 'https://storage.test/direct',
        partSizeBytes: null,
      }),
      fakeFile('occurrences.csv', 10),
      { onProgress: progress }
    );

    expect(progress).toHaveBeenLastCalledWith({ loadedBytes: 10, totalBytes: 10 });
  });

  it('refreshes a failed direct-upload URL once before retrying', async () => {
    vi.useFakeTimers();
    const api = createApi({
      multipart: false,
      uploadUrl: 'https://storage.test/expired',
      partSizeBytes: null,
    });
    const harness = createXhrHarness([{ status: 403 }, { status: 200, etag: '"refreshed"' }]);

    await advanceUntilSettled(upload(api, fakeFile('occurrences.csv', 10)));

    expect(api.request.mock.calls.filter(([path]) => path.endsWith('/url'))).toEqual([
      [expect.stringMatching(/\/url$/), expect.objectContaining({ method: 'POST' })],
    ]);
    expect(harness.requests.map(({ url }) => url)).toEqual([
      'https://storage.test/expired',
      'https://storage.test/refreshed',
    ]);
  });

  it('keeps storage-provider failures generic', async () => {
    vi.useFakeTimers();
    createXhrHarness([{ status: 403 }, { status: 403 }, { status: 403 }]);
    const operation = upload(
      createApi({
        multipart: false,
        uploadUrl: 'https://storage.test/expired?secret=value',
        partSizeBytes: null,
      }),
      fakeFile('occurrences.csv', 10)
    );
    await expect(advanceUntilSettled(operation)).rejects.toThrow(
      'Storage upload failed with status 403.'
    );
  });

  it('pauses the storage request while retaining the server session', async () => {
    const controller = new AbortController();
    const api = createApi({
      multipart: false,
      uploadUrl: 'https://storage.test/direct',
      partSizeBytes: null,
    });
    const harness = createXhrHarness([{ status: 200, pending: true }]);

    const operation = upload(api, fakeFile('occurrences.csv', 10), { signal: controller.signal });
    await vi.waitFor(() => expect(harness.active).toBe(1));
    controller.abort();

    await expect(operation).rejects.toMatchObject({ name: 'AbortError' });
    expect(api.request).not.toHaveBeenCalledWith(
      expect.stringMatching(/upload-datasets\/ds_.*$/),
      expect.objectContaining({ method: 'DELETE' })
    );
  });

  it('continues an existing server upload without creating another dataset', async () => {
    createXhrHarness();
    const api = createApi({
      multipart: false,
      uploadUrl: 'https://storage.test/direct',
      partSizeBytes: null,
    });
    await upload(api, fakeFile('occurrences.csv', 10), {
      datasetId: 'ds_0123456789abcdef0123456789abcdef',
    });
    expect(api.request).not.toHaveBeenCalledWith(
      expect.stringMatching(/\/upload-datasets$/),
      expect.objectContaining({ method: 'POST' })
    );
  });

  it('skips storage transfer when the matching file is already completed', async () => {
    const harness = createXhrHarness();
    await upload(
      createApi({ multipart: false, status: 'completed', uploadUrl: null, partSizeBytes: null }),
      fakeFile('occurrences.csv', 10)
    );
    expect(harness.requests).toHaveLength(0);
  });

  it('limits multipart storage requests to four concurrent parts', async () => {
    const harness = createXhrHarness(
      Array.from({ length: 4 }, () => ({ status: 200, pending: true, etag: '"part"' }))
    );
    const api = createApi({
      multipart: true,
      uploadUrl: null,
      partSizeBytes: 16 * 1024 * 1024,
    });
    const operation = upload(api, fakeFile('predictor.tif', 64 * 1024 * 1024));

    await vi.waitFor(() => expect(harness.requests).toHaveLength(4));
    expect(harness.maximumActive).toBe(4);
    harness.requests.forEach((request) => request.complete());

    await operation;
  });
  it('shares four transfer slots across concurrent dataset uploads', async () => {
    const harness = createXhrHarness(
      Array.from({ length: 8 }, () => ({ status: 200, pending: true, etag: '"part"' }))
    );
    const api = createApi({ multipart: true, uploadUrl: null, partSizeBytes: 16 * 1024 * 1024 });
    const first = upload(api, fakeFile('first.tif', 64 * 1024 * 1024));
    const second = upload(api, fakeFile('second.tif', 64 * 1024 * 1024));

    await vi.waitFor(() => expect(harness.requests).toHaveLength(4));
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(harness.requests).toHaveLength(4);
    while (harness.requests.some((request) => request.complete)) {
      const pending = harness.requests.splice(0);
      pending.forEach((request) => request.complete());
      await new Promise((resolve) => setTimeout(resolve, 0));
      expect(harness.maximumActive).toBeLessThanOrEqual(4);
      if (pending.length === 0) {
        break;
      }
    }

    await Promise.all([first, second]);
    expect(harness.maximumActive).toBe(4);
  });

  it('waits for Retry-After when storage is rate limited', async () => {
    vi.useFakeTimers();
    createXhrHarness([
      { status: 429, retryAfter: '2' },
      { status: 200, etag: '"ok"' },
    ]);
    const api = createApi({
      multipart: false,
      uploadUrl: 'https://storage.test/direct',
      partSizeBytes: null,
    });

    await advanceUntilSettled(upload(api, fakeFile('occurrences.csv', 10)));

    expect(api.request).not.toHaveBeenCalledWith(
      expect.stringMatching(/\/url$/),
      expect.anything()
    );
  });

  it('retries a rate-limited API request after Retry-After, within a bound', async () => {
    vi.useFakeTimers();
    createXhrHarness();
    const api = createApi({
      multipart: false,
      uploadUrl: 'https://storage.test/direct',
      partSizeBytes: null,
    });
    const answer = api.request.getMockImplementation()!;
    let limited = 0;
    api.request.mockImplementation(async (path: string, options?: RequestInit) => {
      if (path.endsWith('/files') && limited < 2) {
        limited += 1;
        return new Response(null, { status: 429, headers: { 'Retry-After': '1' } });
      }
      return answer(path, options);
    });

    await advanceUntilSettled(upload(api, fakeFile('occurrences.csv', 10)));
    expect(limited).toBe(2);

    api.request.mockClear();
    api.request.mockImplementation(async () =>
      Response.json({ code: 'RATE_LIMITED' }, { status: 429, headers: { 'Retry-After': '1' } })
    );
    await expect(
      advanceUntilSettled(upload(api, fakeFile('occurrences.csv', 10)))
    ).rejects.toThrow();
    expect(api.request).toHaveBeenCalledTimes(4);
  });
});

describe('uploadDataset in a batch', () => {
  it('creates and completes through the batch and transfers each file', async () => {
    const harness = createXhrHarness();
    const api = createApi({ multipart: false, uploadUrl: null, partSizeBytes: null });
    const batch = {
      create: vi.fn(async () => ({
        status: 'created' as const,
        dataset: {
          id: 'ds_0123456789abcdef0123456789abcdef',
          analysisId: 'an_0123456789abcdef0123456789abcdef',
          kind: 'occurrence' as const,
          format: 'csv' as const,
          status: 'collecting' as const,
          createdAt: '2026-12-01T00:00:00.000Z',
          expiresAt: '2026-12-01T01:00:00.000Z',
        },
        files: [
          {
            id: 'up_0123456789abcdef0123456789abcdef',
            multipart: false,
            status: 'pending' as const,
            uploadUrl: 'https://storage.test/batched',
            partSizeBytes: null,
          },
        ],
      })),
      complete: vi.fn(async () => ({ status: 'completed' as const }) as never),
      leave: vi.fn(),
    };
    const onProgress = vi.fn();
    const file = fakeFile('occurrences.csv', 10);
    const derivation = {
      kind: 'geotiff-subset' as const,
      original: { name: 'occurrences.csv', size: 100, sha256: 'b'.repeat(64) },
      window: { row: 1, rows: 2, column: 0, columns: 3, width: 3, height: 9 },
      originalBounds: [0, 0, 3, 9] as [number, number, number, number],
      coveredBufferKm: 150,
    };
    setFileDerivation(file, async () => derivation);

    await expect(upload(api, file, { batch, onProgress })).resolves.toBe(
      'ds_0123456789abcdef0123456789abcdef'
    );

    expect(api.request).not.toHaveBeenCalled();
    expect(harness.requests.map((request) => request.url)).toEqual([
      'https://storage.test/batched',
    ]);
    expect(batch.create).toHaveBeenCalledWith(
      expect.objectContaining({
        idempotencyKey: 'upload-key-123',
        files: [expect.objectContaining({ originalName: 'occurrences.csv', size: 10, derivation })],
      }),
      undefined
    );
    expect(batch.complete).toHaveBeenCalledWith(
      {
        idempotencyKey: 'upload-key-123',
        datasetId: 'ds_0123456789abcdef0123456789abcdef',
        files: [{ uploadId: 'up_0123456789abcdef0123456789abcdef', parts: [] }],
      },
      undefined
    );
    expect(onProgress).toHaveBeenLastCalledWith({ loadedBytes: 10, totalBytes: 10 });
  });

  it('continues an existing dataset with the single-dataset requests', async () => {
    createXhrHarness();
    const api = createApi({
      multipart: false,
      uploadUrl: 'https://storage.test/direct',
      partSizeBytes: null,
    });
    const batch = { create: vi.fn(), complete: vi.fn(), leave: vi.fn() };

    await upload(api, fakeFile('occurrences.csv', 10), {
      batch,
      datasetId: 'ds_0123456789abcdef0123456789abcdef',
    });

    expect(batch.create).not.toHaveBeenCalled();
    expect(api.request).toHaveBeenCalled();
  });
});

describe('createLimiter', () => {
  it('runs at most the limit at once and drops cancelled waiters', async () => {
    const limiter = createLimiter(2);
    let active = 0;
    let maximum = 0;
    const releases: Array<() => void> = [];
    const task = () =>
      new Promise<void>((resolve) => {
        active += 1;
        maximum = Math.max(maximum, active);
        releases.push(() => {
          active -= 1;
          resolve();
        });
      });
    const controller = new AbortController();
    const started = vi.fn();
    const runs = [limiter.run(task), limiter.run(task), limiter.run(task)];
    const cancelled = limiter.run(async () => started(), controller.signal);
    controller.abort();

    await expect(cancelled).rejects.toThrow('cancelled');
    while (releases.length > 0) {
      releases.shift()!();
      await new Promise((resolve) => setTimeout(resolve, 0));
    }
    await Promise.all(runs);
    expect(maximum).toBe(2);
    expect(started).not.toHaveBeenCalled();
  });
});

describe('retryAfterMilliseconds', () => {
  it('reads seconds and dates and bounds the wait', () => {
    expect(retryAfterMilliseconds('3')).toBe(3000);
    expect(retryAfterMilliseconds('600')).toBe(30_000);
    expect(retryAfterMilliseconds(new Date(10_000).toUTCString(), 4000)).toBe(6000);
    expect(retryAfterMilliseconds('soon')).toBeUndefined();
    expect(retryAfterMilliseconds(null)).toBeUndefined();
  });
});

describe('hashFile', () => {
  const abcHash = 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad';

  it('hashes on the main thread when no worker can run', async () => {
    await expect(hashFile(new File(['abc'], 'abc.txt'))).resolves.toBe(abcHash);
  });

  it('uses a pooled worker when one is available', async () => {
    class HashingWorker {
      public onmessage?: (event: { data: unknown }) => void;
      public onerror?: () => void;
      public onmessageerror?: () => void;
      public terminate = vi.fn();
      public postMessage(message: { id: number; operation: string }): void {
        queueMicrotask(() => this.onmessage?.({ data: { id: message.id, result: 'from-worker' } }));
      }
    }
    vi.stubGlobal('Worker', HashingWorker);

    await expect(hashFile(new File(['abc'], 'abc.txt'))).resolves.toBe('from-worker');
  });

  it('falls back to the main thread when the worker fails', async () => {
    class FailingWorker {
      public onmessage?: (event: { data: unknown }) => void;
      public onerror?: () => void;
      public onmessageerror?: () => void;
      public terminate = vi.fn();
      public postMessage(): void {
        queueMicrotask(() => this.onerror?.());
      }
    }
    vi.stubGlobal('Worker', FailingWorker);

    await expect(hashFile(new File(['abc'], 'abc.txt'))).resolves.toBe(abcHash);
  });

  it('stops when cancelled', async () => {
    const controller = new AbortController();
    controller.abort();

    await expect(hashFile(new File(['abc'], 'abc.txt'), controller.signal)).rejects.toThrow(
      'cancelled'
    );
  });
});
