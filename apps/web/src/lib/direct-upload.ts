'use client';

import { sha256File } from '../features/raster/file-hash';
import { requestFromPool } from '../features/raster/raster-worker-pool';
import type { UploadFileDerivation } from '@ecosuitability/contracts';
import { responseError } from './api-error';
import type { UploadBatchParticipant } from './upload-batch';
import { fileDerivation } from './upload-derivations';

export type ApiClient = {
  request: (path: string, options?: RequestInit) => Promise<Response>;
};

export type DirectUploadFile = {
  file: File;
  component?: 'shp' | 'shx' | 'dbf' | 'prj' | 'cpg';
};

export type UploadProgress = {
  loadedBytes: number;
  totalBytes: number;
};

export type UploadDatasetOptions = {
  idempotencyKey: string;
  datasetId?: string;
  replaceDatasetId?: string;
  resume?: DirectUploadResumeState;
  signal?: AbortSignal;
  onDatasetReady?: (datasetId: string) => void;
  onProgress?: (progress: UploadProgress) => void;
  /** Sends a new dataset's create and complete steps with the other uploads in its batch. */
  batch?: UploadBatchParticipant;
};

export type DirectUploadResumeState = {
  completedParts: Map<string, UploadPart[]>;
};

type CreatedDataset = { dataset: { id: string } };

type CreatedFile = {
  file: {
    id: string;
    multipart: boolean;
    status: 'pending' | 'completed' | 'aborted';
    uploadUrl: string | null;
    partSizeBytes: number | null;
  };
};

type UploadPart = { partNumber: number; etag: string };

const defaultPartSizeBytes = 16 * 1024 * 1024;

const partBatchSize = 20;

const maxConcurrentUploads = 4;

const maxAttempts = 3;

const maxRateLimitRetries = 3;

const maxRetryAfterMilliseconds = 30_000;

const abortError = (): DOMException => new DOMException('The upload was cancelled.', 'AbortError');

/** Bounds how many tasks run at once across every caller; cancelled waiters leave the queue. */
export const createLimiter = (limit: number) => {
  let active = 0;
  const waiting: Array<() => void> = [];

  const release = (): void => {
    active -= 1;
    waiting.shift()?.();
  };

  const acquire = async (signal: AbortSignal | undefined): Promise<void> => {
    if (signal?.aborted) {
      throw abortError();
    }
    if (active < limit) {
      active += 1;
      return;
    }
    await new Promise<void>((resolve, reject) => {
      const start = (): void => {
        signal?.removeEventListener('abort', cancel);
        active += 1;
        resolve();
      };
      const cancel = (): void => {
        const index = waiting.indexOf(start);
        if (index >= 0) {
          waiting.splice(index, 1);
        }
        reject(abortError());
      };
      waiting.push(start);
      signal?.addEventListener('abort', cancel, { once: true });
    });
  };

  return {
    run: async <T>(task: () => Promise<T>, signal?: AbortSignal): Promise<T> => {
      await acquire(signal);
      try {
        return await task();
      } finally {
        release();
      }
    },
  };
};

// Every file and part of every dataset shares these transfer slots.
const transfers = createLimiter(maxConcurrentUploads);

/**
 * Hashes in a pooled worker so the page stays responsive. If no worker can run, it hashes on the
 * main thread in small chunks with a yield between them.
 */
export const hashFile = async (file: File, signal?: AbortSignal): Promise<string> => {
  try {
    return await requestFromPool('hash', { file }, signal);
  } catch {
    if (signal?.aborted) {
      throw abortError();
    }
    return sha256File(file, { chunkBytes: 1024 * 1024, yieldBetweenChunks: true, signal });
  }
};

/** Milliseconds a Retry-After value asks to wait, bounded, or undefined when it is absent. */
export const retryAfterMilliseconds = (
  value: string | null,
  now = Date.now()
): number | undefined => {
  if (!value) {
    return undefined;
  }
  const seconds = Number(value);
  const milliseconds = Number.isFinite(seconds) ? seconds * 1000 : Date.parse(value) - now;
  if (!Number.isFinite(milliseconds)) {
    return undefined;
  }
  return Math.min(maxRetryAfterMilliseconds, Math.max(0, milliseconds));
};

class StorageUploadError extends Error {
  public constructor(
    message: string,
    public readonly retryAfter?: number
  ) {
    super(message);
  }
}

export const uploadDataset = async (
  api: ApiClient,
  analysisId: string,
  kind: 'occurrence' | 'predictor',
  format: 'csv' | 'xlsx' | 'geojson' | 'gpkg' | 'shapefile' | 'geotiff' | 'geotiff-zip',
  files: DirectUploadFile[],
  options: UploadDatasetOptions
): Promise<string> => {
  const batch = options.datasetId ? undefined : options.batch;
  if (batch) {
    return uploadBatchedDataset(api, analysisId, kind, format, files, options, batch);
  }

  const datasetId =
    options.datasetId ??
    (
      await requestJson<CreatedDataset>(api, `/v1/analyses/${analysisId}/upload-datasets`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Idempotency-Key': options.idempotencyKey,
        },
        body: JSON.stringify({ kind, format, replaceDatasetId: options.replaceDatasetId }),
        signal: options.signal,
      })
    ).dataset.id;
  options.onDatasetReady?.(datasetId);
  const reportProgress = progressReporter(files, options);

  const uploads = await Promise.all(
    files.map(async ({ file, component }) => {
      const [digest, derivation] = await Promise.all([
        hashFile(file, options.signal),
        fileDerivation(file),
      ]);
      const createdFile = await requestJson<CreatedFile>(
        api,
        `/v1/analyses/${analysisId}/upload-datasets/${datasetId}/files`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Idempotency-Key': `${options.idempotencyKey}-file-${datasetId.slice(-8)}-${digest.slice(0, 12)}`,
          },
          body: JSON.stringify(fileRequest(file, digest, component, derivation)),
          signal: options.signal,
        }
      );
      return { file, upload: createdFile.file };
    })
  );

  for (const { file, upload } of uploads) {
    if (upload.status === 'completed') {
      reportProgress(file, file.size);
      continue;
    }
    const parts = await uploadFile(
      api,
      analysisId,
      datasetId,
      file,
      upload,
      options.resume,
      options.signal,
      (loaded) => reportProgress(file, loaded)
    );
    await requestNoContent(
      api,
      `/v1/analyses/${analysisId}/upload-datasets/${datasetId}/files/${upload.id}/complete`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Idempotency-Key': `${options.idempotencyKey}-complete-${upload.id.slice(-8)}`,
        },
        body: JSON.stringify({ parts }),
        signal: options.signal,
      }
    );
  }

  await requestJson(api, `/v1/analyses/${analysisId}/upload-datasets/${datasetId}/complete`, {
    method: 'POST',
    headers: { 'Idempotency-Key': `${options.idempotencyKey}-attach-${datasetId.slice(-8)}` },
    signal: options.signal,
  });
  return datasetId;
};

const fileRequest = (
  file: File,
  digest: string,
  component: DirectUploadFile['component'],
  derivation: UploadFileDerivation | undefined
) => ({
  originalName: file.name,
  size: file.size,
  sha256: digest,
  contentType: file.type || undefined,
  component,
  derivation,
});

const progressReporter = (files: DirectUploadFile[], options: UploadDatasetOptions) => {
  const progress = new Map<File, number>();
  const totalBytes = files.reduce((total, entry) => total + entry.file.size, 0);
  return (file: File, loadedBytes: number): void => {
    progress.set(file, loadedBytes);
    options.onProgress?.({
      loadedBytes: Array.from(progress.values()).reduce((total, value) => total + value, 0),
      totalBytes,
    });
  };
};

// The server derives the same per-file and completion keys from the dataset's key as the
// single-dataset requests above use, so either path can continue what the other started.
const uploadBatchedDataset = async (
  api: ApiClient,
  analysisId: string,
  kind: 'occurrence' | 'predictor',
  format: 'csv' | 'xlsx' | 'geojson' | 'gpkg' | 'shapefile' | 'geotiff' | 'geotiff-zip',
  files: DirectUploadFile[],
  options: UploadDatasetOptions,
  batch: UploadBatchParticipant
): Promise<string> => {
  const [digests, derivations] = await Promise.all([
    Promise.all(files.map(({ file }) => hashFile(file, options.signal))),
    Promise.all(files.map(({ file }) => fileDerivation(file))),
  ]);
  const created = await batch.create(
    {
      idempotencyKey: options.idempotencyKey,
      kind,
      format,
      replaceDatasetId: options.replaceDatasetId,
      files: files.map(({ file, component }, index) =>
        fileRequest(file, digests[index], component, derivations[index])
      ),
    },
    options.signal
  );
  const datasetId = created.dataset.id;
  options.onDatasetReady?.(datasetId);
  const reportProgress = progressReporter(files, options);
  const completed: Array<{ uploadId: string; parts: UploadPart[] }> = [];
  for (const [index, { file }] of files.entries()) {
    const upload = created.files[index];
    if (upload.status === 'completed') {
      reportProgress(file, file.size);
      continue;
    }
    const parts = await uploadFile(
      api,
      analysisId,
      datasetId,
      file,
      upload,
      options.resume,
      options.signal,
      (loaded) => reportProgress(file, loaded)
    );
    completed.push({ uploadId: upload.id, parts });
  }
  await batch.complete(
    { idempotencyKey: options.idempotencyKey, datasetId, files: completed },
    options.signal
  );
  return datasetId;
};

const uploadFile = async (
  api: ApiClient,
  analysisId: string,
  datasetId: string,
  file: File,
  upload: CreatedFile['file'],
  resume: DirectUploadResumeState | undefined,
  signal: AbortSignal | undefined,
  onProgress: (loadedBytes: number) => void
): Promise<UploadPart[]> => {
  if (!upload.multipart) {
    if (!upload.uploadUrl) {
      throw new Error('Upload initialization did not return a URL.');
    }

    await putWithRetry(upload.uploadUrl, file, file.type, signal, onProgress, async () => {
      const refreshed = await requestJson<{ uploadUrl: string }>(
        api,
        `/v1/analyses/${analysisId}/upload-datasets/${datasetId}/files/${upload.id}/url`,
        { method: 'POST', signal }
      );
      return refreshed.uploadUrl;
    });
    return [];
  }

  const partSize = upload.partSizeBytes ?? defaultPartSizeBytes;
  const partCount = Math.ceil(file.size / partSize);
  const resumeKey = `${upload.id}:${file.size}`;
  const completedParts = [...(resume?.completedParts.get(resumeKey) ?? [])];
  let loadedBytes = completedParts.reduce(
    (total, part) => total + Math.min(partSize, file.size - (part.partNumber - 1) * partSize),
    0
  );
  onProgress(loadedBytes);

  for (let start = 1; start <= partCount; start += partBatchSize) {
    const completedNumbers = new Set(completedParts.map((part) => part.partNumber));
    const partNumbers = Array.from(
      { length: Math.min(partBatchSize, partCount - start + 1) },
      (_, index) => start + index
    ).filter((partNumber) => !completedNumbers.has(partNumber));
    if (partNumbers.length === 0) {
      continue;
    }
    const signed = await requestJson<{ parts: Array<{ partNumber: number; url: string }> }>(
      api,
      `/v1/analyses/${analysisId}/upload-datasets/${datasetId}/files/${upload.id}/parts`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ partNumbers }),
        signal,
      }
    );
    const currentBytes = new Map<number, number>();
    const batch: UploadPart[] = [];
    await runWithConcurrency(signed.parts, maxConcurrentUploads, async (part) => {
      const partStart = (part.partNumber - 1) * partSize;
      const body = file.slice(partStart, Math.min(partStart + partSize, file.size));
      const etag = await putWithRetry(
        part.url,
        body,
        undefined,
        signal,
        (uploaded) => {
          currentBytes.set(part.partNumber, uploaded);
          onProgress(
            loadedBytes +
              Array.from(currentBytes.values()).reduce((total, value) => total + value, 0)
          );
        },
        async () => {
          const refreshed = await requestJson<{
            parts: Array<{ partNumber: number; url: string }>;
          }>(
            api,
            `/v1/analyses/${analysisId}/upload-datasets/${datasetId}/files/${upload.id}/parts`,
            {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ partNumbers: [part.partNumber] }),
              signal,
            }
          );
          return refreshed.parts[0].url;
        }
      );
      batch.push({ partNumber: part.partNumber, etag });
    });
    completedParts.push(...batch);
    resume?.completedParts.set(resumeKey, [...completedParts]);
    loadedBytes += batch.reduce(
      (total, part) => total + Math.min(partSize, file.size - (part.partNumber - 1) * partSize),
      0
    );
    onProgress(loadedBytes);
  }

  return completedParts.sort((left, right) => left.partNumber - right.partNumber);
};

const putWithRetry = async (
  url: string,
  body: Blob,
  contentType: string | undefined,
  signal: AbortSignal | undefined,
  onProgress: (loadedBytes: number) => void,
  refreshUrl?: () => Promise<string>
): Promise<string> => {
  let lastError: Error | undefined;
  let activeUrl = url;
  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    try {
      return await transfers.run(
        () => putWithXhr(activeUrl, body, contentType, signal, onProgress),
        signal
      );
    } catch (error) {
      if (signal?.aborted) {
        throw new DOMException('The upload was cancelled.', 'AbortError');
      }

      lastError = error instanceof Error ? error : new Error('The upload failed.');
      if (attempt === maxAttempts) {
        break;
      }

      const retryAfter = error instanceof StorageUploadError ? error.retryAfter : undefined;
      if (attempt === 1 && refreshUrl && retryAfter === undefined) {
        activeUrl = await refreshUrl();
      }

      await delay(retryAfter ?? 2 ** (attempt - 1) * 250 + Math.random() * 250, signal);
    }
  }

  throw lastError ?? new Error('The upload failed.');
};

const putWithXhr = async (
  url: string,
  body: Blob,
  contentType: string | undefined,
  signal: AbortSignal | undefined,
  onProgress: (loadedBytes: number) => void
): Promise<string> =>
  new Promise((resolve, reject) => {
    const request = new XMLHttpRequest();
    const abort = (): void => request.abort();
    signal?.addEventListener('abort', abort, { once: true });
    request.open('PUT', url);
    if (contentType) {
      request.setRequestHeader('Content-Type', contentType);
    }
    request.upload.onprogress = (event) => {
      if (event.lengthComputable) {
        onProgress(event.loaded);
      }
    };
    request.onload = () => {
      signal?.removeEventListener('abort', abort);
      if (request.status >= 200 && request.status < 300) {
        const etag = request.getResponseHeader('ETag');
        if (etag) {
          resolve(etag);
        } else {
          reject(new Error('Storage did not return an ETag.'));
        }
        return;
      }
      reject(
        new StorageUploadError(
          `Storage upload failed with status ${request.status}.`,
          request.status === 429 || request.status === 503
            ? retryAfterMilliseconds(request.getResponseHeader('Retry-After'))
            : undefined
        )
      );
    };
    request.onerror = () => reject(new Error('Storage upload failed.'));
    request.onabort = () => reject(new DOMException('The upload was cancelled.', 'AbortError'));
    request.send(body);
  });

// A rate-limited request is retried after the time the API asks for. Requests that change state
// carry idempotency keys, so repeating them is safe.
const requestWithRateLimit = async (
  api: ApiClient,
  path: string,
  options: RequestInit
): Promise<Response> => {
  for (let retry = 0; ; retry += 1) {
    const response = await api.request(path, options);
    if (response.status !== 429 || retry === maxRateLimitRetries) {
      return response;
    }
    await delay(
      retryAfterMilliseconds(response.headers.get('Retry-After')) ?? 1000 * 2 ** retry,
      options.signal ?? undefined
    );
  }
};

export const requestJson = async <T>(
  api: ApiClient,
  path: string,
  options: RequestInit
): Promise<T> => {
  const response = await requestWithRateLimit(api, path, options);
  if (!response.ok) {
    throw await responseError(response);
  }

  return response.json() as Promise<T>;
};

const requestNoContent = async (
  api: ApiClient,
  path: string,
  options: RequestInit
): Promise<void> => {
  const response = await requestWithRateLimit(api, path, options);
  if (!response.ok) {
    throw await responseError(response);
  }
};

const runWithConcurrency = async <T>(
  values: T[],
  concurrency: number,
  operation: (value: T) => Promise<void>
): Promise<void> => {
  let next = 0;
  const worker = async (): Promise<void> => {
    while (next < values.length) {
      const index = next;
      next += 1;
      await operation(values[index]);
    }
  };
  await Promise.all(Array.from({ length: Math.min(concurrency, values.length) }, worker));
};

const delay = async (milliseconds: number, signal: AbortSignal | undefined): Promise<void> =>
  new Promise((resolve, reject) => {
    const timeout = setTimeout(resolve, milliseconds);
    signal?.addEventListener(
      'abort',
      () => {
        clearTimeout(timeout);
        reject(abortError());
      },
      { once: true }
    );
  });
