'use client';

import {
  uploadBatchLimit,
  type ErrorCode,
  type UploadBatchCompleteRequest,
  type UploadBatchCompleteResponse,
  type UploadBatchCreateRequest,
  type UploadBatchCreateResponse,
} from '@ecosuitability/contracts';
import { ApiClientError } from './api-error';
import { requestJson, type ApiClient } from './direct-upload';

type CreateItem = UploadBatchCreateRequest['datasets'][number];

type CreatedItem = Extract<UploadBatchCreateResponse['results'][number], { status: 'created' }>;

type CompleteItem = UploadBatchCompleteRequest['datasets'][number];

type CompletedItem = Extract<
  UploadBatchCompleteResponse['results'][number],
  { status: 'completed' }
>;

type Outcome<Result> = { ok: true; value: Result } | { ok: false; error: Error };

type Pending<Item, Result> = {
  item: Item;
  resolve: (value: Result) => void;
  reject: (error: Error) => void;
};

/** One upload's place in a batch: it creates once and completes once, or leaves. */
export type UploadBatchParticipant = {
  create: (item: CreateItem, signal?: AbortSignal) => Promise<CreatedItem>;
  complete: (item: CompleteItem, signal?: AbortSignal) => Promise<CompletedItem>;
  leave: () => void;
};

const failureStatus: Partial<Record<string, number>> = {
  NOT_FOUND: 404,
  CONFLICT: 409,
  VALIDATION_FAILED: 422,
};

const itemError = (error: { code: string; message: string }): ApiClientError =>
  new ApiClientError(failureStatus[error.code] ?? 400, error.code as ErrorCode, error.message);

const abortError = (): DOMException => new DOMException('The upload was cancelled.', 'AbortError');

// Holds submissions until every expected participant has submitted or left, then sends them in
// requests of at most the batch limit.
const createCoalescer = <Item, Result>(
  expected: number,
  send: (items: Item[]) => Promise<Array<Outcome<Result>>>
) => {
  let remaining = expected;
  const pending: Array<Pending<Item, Result>> = [];

  const flush = (count: number): void => {
    const batch = pending.splice(0, count);
    if (batch.length === 0) {
      return;
    }
    send(batch.map((entry) => entry.item)).then(
      (outcomes) => {
        batch.forEach((entry, index) => {
          const outcome = outcomes[index];
          if (outcome?.ok) {
            entry.resolve(outcome.value);
          } else {
            entry.reject(outcome?.error ?? new Error('The upload batch returned no result.'));
          }
        });
      },
      (error: unknown) => {
        const failure = error instanceof Error ? error : new Error('The upload batch failed.');
        batch.forEach((entry) => entry.reject(failure));
      }
    );
  };

  const settle = (): void => {
    while (pending.length >= uploadBatchLimit) {
      flush(uploadBatchLimit);
    }
    if (remaining <= 0) {
      while (pending.length > 0) {
        flush(uploadBatchLimit);
      }
    }
  };

  return {
    submit: (item: Item, signal?: AbortSignal): Promise<Result> => {
      remaining -= 1;
      const result = new Promise<Result>((resolve, reject) => {
        if (signal?.aborted) {
          reject(abortError());
          return;
        }
        const entry: Pending<Item, Result> = { item, resolve, reject };
        pending.push(entry);
        signal?.addEventListener(
          'abort',
          () => {
            const index = pending.indexOf(entry);
            if (index >= 0) {
              pending.splice(index, 1);
              reject(abortError());
            }
          },
          { once: true }
        );
      });
      settle();
      return result;
    },
    leave: (): void => {
      remaining -= 1;
      settle();
    },
  };
};

/**
 * Groups the create and complete steps of uploads started together into a few requests. Each
 * participant must create and complete, or leave, so the others are never kept waiting.
 */
export const createUploadBatch = (api: ApiClient, analysisId: string, size: number) => {
  const creates = createCoalescer<CreateItem, CreatedItem>(size, async (datasets) => {
    const response = await requestJson<UploadBatchCreateResponse>(
      api,
      `/v1/analyses/${analysisId}/upload-batches`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ datasets } satisfies UploadBatchCreateRequest),
      }
    );
    return response.results.map((result) =>
      result.status === 'created'
        ? { ok: true, value: result }
        : { ok: false, error: itemError(result.error) }
    );
  });
  const completes = createCoalescer<CompleteItem, CompletedItem>(size, async (datasets) => {
    const response = await requestJson<UploadBatchCompleteResponse>(
      api,
      `/v1/analyses/${analysisId}/upload-batches/complete`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ datasets } satisfies UploadBatchCompleteRequest),
      }
    );
    return response.results.map((result) =>
      result.status === 'completed'
        ? { ok: true, value: result }
        : { ok: false, error: itemError(result.error) }
    );
  });

  return {
    participant: (): UploadBatchParticipant => {
      let created = false;
      let completed = false;
      return {
        create: (item, signal) => {
          created = true;
          return creates.submit(item, signal);
        },
        complete: (item, signal) => {
          completed = true;
          return completes.submit(item, signal);
        },
        leave: () => {
          if (!created) {
            created = true;
            creates.leave();
          }
          if (!completed) {
            completed = true;
            completes.leave();
          }
        },
      };
    },
  };
};

export type UploadBatch = ReturnType<typeof createUploadBatch>;
