import type {
  IdempotencyKey,
  Principal,
  UploadBatchCreateRequest,
} from '@ecosuitability/contracts';
import {
  uploadBatchCompleteRequestSchema,
  uploadBatchCreateRequestSchema,
} from '@ecosuitability/contracts';
import { describe, expect, it, vi } from 'vitest';
import { ApiException } from '../platform/errors/api.exception';
import { UploadBatchService } from './upload-batch.service';

const principal: Principal = {
  userId: 'user_123',
  sessionId: 'sess_123',
  role: 'user',
};

const analysisId = 'an_0123456789abcdef0123456789abcdef';

const sha256 = 'A'.repeat(64);

const datasetId = (index: number) => `ds_${String(index).padStart(32, '0')}`;

const uploadId = (index: number) => `up_${String(index).padStart(32, '0')}`;

const publicDataset = (id: string) => ({
  id,
  analysisId,
  kind: 'predictor' as const,
  format: 'geotiff' as const,
  status: 'collecting' as const,
  createdAt: '2026-12-01T00:00:00.000Z',
  expiresAt: '2026-12-01T01:00:00.000Z',
});

const file = (name: string) => ({
  originalName: name,
  size: 10,
  sha256,
});

const createRequest = (count: number): UploadBatchCreateRequest => ({
  datasets: Array.from({ length: count }, (_, index) => ({
    idempotencyKey: `dataset-key-${index}`,
    kind: 'predictor' as const,
    format: 'geotiff' as const,
    files: [file(`layer-${index}.tif`)],
  })),
});

// Replays a stored result for a key with the same payload, as the Redis-backed ledger does.
const createLedger = () => {
  const completed = new Map<string, { payload: string; value: unknown }>();
  const execute = vi.fn(
    async (
      _principal: Principal,
      _analysisId: string,
      key: IdempotencyKey,
      operation: string,
      payload: unknown,
      handler: () => Promise<unknown>,
    ) => {
      const fingerprint = JSON.stringify({ operation, payload });
      const stored = completed.get(key);
      if (stored) {
        if (stored.payload !== fingerprint) {
          throw new ApiException(409, 'CONFLICT', 'The key was reused.');
        }
        return stored.value;
      }
      const value = await handler();
      completed.set(key, { payload: fingerprint, value });
      return value;
    },
  );
  return { execute, completed };
};

const createService = () => {
  const created = new Map<string, string>();
  const uploads = {
    createDataset: vi.fn(async (_principal, _analysis, key: string) => {
      const id = created.get(key) ?? datasetId(created.size);
      const replayed = created.has(key);
      created.set(key, id);
      return { dataset: publicDataset(id), replayed };
    }),
    addFile: vi.fn(async (_principal, _analysis, id: string) => ({
      id: uploadId(Number(id.slice(-2))),
      multipart: false,
      status: 'pending' as const,
      uploadUrl: `https://storage.test/${id}`,
      partSizeBytes: null,
    })),
    completeFile: vi.fn(async () => undefined),
    completeDataset: vi.fn(async (_principal, _analysis, id: string) => ({
      ...publicDataset(id),
      status: 'attached',
    })),
  };
  const ledger = createLedger();
  const service = new UploadBatchService(
    uploads as never,
    { execute: ledger.execute } as never,
  );
  return { service, uploads, ledger };
};

describe('UploadBatchService', () => {
  it('creates every dataset and its files in one request', async () => {
    const { service, uploads } = createService();

    const response = await service.create(
      principal,
      analysisId,
      createRequest(19),
    );

    expect(response.results).toHaveLength(19);
    expect(
      response.results.every((result) => result.status === 'created'),
    ).toBe(true);
    expect(uploads.addFile).toHaveBeenCalledTimes(19);
    expect(uploads.createDataset).toHaveBeenCalledWith(
      principal,
      analysisId,
      'dataset-key-0',
      { kind: 'predictor', format: 'geotiff' },
    );
  });

  it('uses the keys of the single-dataset endpoints, so retries replay', async () => {
    const { service, uploads, ledger } = createService();

    await service.create(principal, analysisId, createRequest(2));
    await service.create(principal, analysisId, createRequest(2));

    expect(uploads.addFile).toHaveBeenCalledTimes(2);
    expect([...ledger.completed.keys()]).toEqual([
      `dataset-key-0-file-${datasetId(0).slice(-8)}-${'a'.repeat(12)}`,
      `dataset-key-1-file-${datasetId(1).slice(-8)}-${'a'.repeat(12)}`,
    ]);
  });

  it('reports a failed dataset without hiding the others', async () => {
    const { service, uploads } = createService();
    uploads.addFile.mockRejectedValueOnce(
      new ApiException(422, 'VALIDATION_FAILED', 'The file is too large.'),
    );

    const response = await service.create(
      principal,
      analysisId,
      createRequest(3),
    );

    expect(response.results.map((result) => result.status)).toEqual([
      'failed',
      'created',
      'created',
    ]);
    expect(response.results[0]).toMatchObject({
      error: { code: 'VALIDATION_FAILED', message: 'The file is too large.' },
    });

    // Retrying repeats only the failed file; the dataset itself replays.
    const retried = await service.create(
      principal,
      analysisId,
      createRequest(3),
    );
    expect(retried.results.every((result) => result.status === 'created')).toBe(
      true,
    );
    expect(uploads.addFile).toHaveBeenCalledTimes(4);
  });

  it("reports another user's or a missing dataset as that dataset's failure", async () => {
    const { service, uploads } = createService();
    uploads.completeDataset.mockRejectedValueOnce(
      new ApiException(
        404,
        'NOT_FOUND',
        'The requested resource was not found.',
      ),
    );

    const response = await service.complete(principal, analysisId, {
      datasets: [
        {
          idempotencyKey: 'dataset-key-0',
          datasetId: datasetId(0),
          files: [{ uploadId: uploadId(0), parts: [] }],
        },
        {
          idempotencyKey: 'dataset-key-1',
          datasetId: datasetId(1),
          files: [{ uploadId: uploadId(1), parts: [] }],
        },
      ],
    });

    expect(response.results.map((result) => result.status)).toEqual([
      'failed',
      'completed',
    ]);
    expect(response.results[0]).toMatchObject({ error: { code: 'NOT_FOUND' } });
  });

  it('completes files and attaches datasets with replayable keys', async () => {
    const { service, uploads, ledger } = createService();
    uploads.completeDataset.mockRejectedValueOnce(
      new ApiException(409, 'CONFLICT', 'The analysis inputs changed.'),
    );
    const request = {
      datasets: [
        {
          idempotencyKey: 'dataset-key-0',
          datasetId: datasetId(0),
          files: [{ uploadId: uploadId(0), parts: [] }],
        },
      ],
    };

    const first = await service.complete(principal, analysisId, request);
    const second = await service.complete(principal, analysisId, request);

    expect(first.results[0]).toMatchObject({
      status: 'failed',
      error: { code: 'CONFLICT' },
    });
    expect(second.results[0]).toMatchObject({ status: 'completed' });
    expect(uploads.completeFile).toHaveBeenCalledTimes(1);
    expect(
      ledger.completed.has(`dataset-key-0-complete-${uploadId(0).slice(-8)}`),
    ).toBe(true);
    expect(
      ledger.completed.has(`dataset-key-0-attach-${datasetId(0).slice(-8)}`),
    ).toBe(true);
  });

  it('fails the whole request on an unexpected error', async () => {
    const { service, uploads } = createService();
    uploads.createDataset.mockRejectedValueOnce(new Error('Redis is down.'));

    await expect(
      service.create(principal, analysisId, createRequest(2)),
    ).rejects.toThrow('Redis is down.');
  });

  it('bounds batch and file counts', () => {
    expect(
      uploadBatchCreateRequestSchema.safeParse(createRequest(20)).success,
    ).toBe(true);
    expect(
      uploadBatchCreateRequestSchema.safeParse(createRequest(21)).success,
    ).toBe(false);
    expect(
      uploadBatchCompleteRequestSchema.safeParse({
        datasets: [
          {
            idempotencyKey: 'dataset-key-0',
            datasetId: datasetId(0),
            files: Array.from({ length: 9 }, (_, index) => ({
              uploadId: uploadId(index),
            })),
          },
        ],
      }).success,
    ).toBe(false);
  });
});
