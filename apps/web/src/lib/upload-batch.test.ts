import { describe, expect, it, vi } from 'vitest';
import type { ApiClient } from './direct-upload';
import { createUploadBatch } from './upload-batch';

const analysisId = 'an_0123456789abcdef0123456789abcdef';

const datasetId = (index: number) => `ds_${String(index).padStart(32, '0')}`;

const dataset = (index: number) => ({
  id: datasetId(index),
  analysisId,
  kind: 'predictor',
  format: 'geotiff',
  status: 'collecting',
  createdAt: '2026-12-01T00:00:00.000Z',
  expiresAt: '2026-12-01T01:00:00.000Z',
});

const createItem = (index: number) => ({
  idempotencyKey: `dataset-key-${index}`,
  kind: 'predictor' as const,
  format: 'geotiff' as const,
  files: [{ originalName: `layer-${index}.tif`, size: 10, sha256: 'a'.repeat(64) }],
});

type Item = { idempotencyKey: string };

const createApi = (failKeys: string[] = []) => {
  const request = vi.fn(async (path: string, options?: RequestInit) => {
    const { datasets } = JSON.parse(String(options?.body)) as { datasets: Item[] };
    const index = (item: Item) => Number(item.idempotencyKey.split('-').at(-1));
    const failed = (item: Item) => failKeys.includes(item.idempotencyKey);
    const failure = { status: 'failed', error: { code: 'CONFLICT', message: 'Changed.' } };
    if (path.endsWith('/upload-batches')) {
      return Response.json({
        results: datasets.map((item) =>
          failed(item) ? failure : { status: 'created', dataset: dataset(index(item)), files: [] }
        ),
      });
    }
    return Response.json({
      results: datasets.map((item) =>
        failed(item) ? failure : { status: 'completed', dataset: dataset(index(item)) }
      ),
    });
  });
  return { request } satisfies ApiClient;
};

const complete = (index: number) => ({
  idempotencyKey: `dataset-key-${index}`,
  datasetId: datasetId(index),
  files: [],
});

describe('createUploadBatch', () => {
  it('sends 19 uploads in one create and one complete request', async () => {
    const api = createApi();
    const batch = createUploadBatch(api, analysisId, 19);
    const participants = Array.from({ length: 19 }, () => batch.participant());

    const created = await Promise.all(
      participants.map((participant, index) => participant.create(createItem(index)))
    );
    await Promise.all(
      participants.map((participant, index) => participant.complete(complete(index)))
    );

    expect(created.map((result) => result.dataset.id)).toEqual(
      Array.from({ length: 19 }, (_, index) => datasetId(index))
    );
    expect(api.request).toHaveBeenCalledTimes(2);
    expect(api.request.mock.calls.map(([path]) => path)).toEqual([
      `/v1/analyses/${analysisId}/upload-batches`,
      `/v1/analyses/${analysisId}/upload-batches/complete`,
    ]);
  });

  it('splits more than twenty uploads into bounded requests', async () => {
    const api = createApi();
    const batch = createUploadBatch(api, analysisId, 25);

    await Promise.all(
      Array.from({ length: 25 }, (_, index) => batch.participant().create(createItem(index)))
    );

    const sizes = api.request.mock.calls.map(
      ([, options]) =>
        (JSON.parse(String(options?.body)) as { datasets: unknown[] }).datasets.length
    );
    expect(sizes).toEqual([20, 5]);
  });

  it('does not wait for a participant that leaves or is cancelled', async () => {
    const api = createApi();
    const batch = createUploadBatch(api, analysisId, 3);
    const first = batch.participant();
    const paused = batch.participant();
    const absent = batch.participant();
    const controller = new AbortController();

    const created = first.create(createItem(0));
    const cancelled = paused.create(createItem(1), controller.signal);
    controller.abort();
    absent.leave();

    await expect(cancelled).rejects.toThrow('cancelled');
    await expect(created).resolves.toMatchObject({ dataset: { id: datasetId(0) } });
    const { datasets } = JSON.parse(String(api.request.mock.calls[0][1]?.body)) as {
      datasets: Item[];
    };
    expect(datasets.map((item) => item.idempotencyKey)).toEqual(['dataset-key-0']);
  });

  it("rejects only a failed dataset's upload", async () => {
    const api = createApi(['dataset-key-1']);
    const batch = createUploadBatch(api, analysisId, 2);

    const results = await Promise.allSettled([
      batch.participant().create(createItem(0)),
      batch.participant().create(createItem(1)),
    ]);

    expect(results[0].status).toBe('fulfilled');
    expect(results[1]).toMatchObject({
      status: 'rejected',
      reason: { code: 'CONFLICT', status: 409, message: 'Changed.' },
    });
  });

  it('rejects every upload in a request that fails', async () => {
    const api = createApi();
    api.request.mockResolvedValue(Response.json({}, { status: 500 }));
    const batch = createUploadBatch(api, analysisId, 2);

    const results = await Promise.allSettled([
      batch.participant().create(createItem(0)),
      batch.participant().create(createItem(1)),
    ]);

    expect(results.every((result) => result.status === 'rejected')).toBe(true);
  });
});
