import type { Principal } from '@ecosuitability/contracts';
import { describe, expect, it, vi } from 'vitest';
import { UploadService } from './upload.service';

const principal: Principal = {
  userId: 'user_123',
  sessionId: 'sess_123',
  role: 'user',
};

const dataset = {
  id: 'ds_0123456789abcdef0123456789abcdef',
  analysisId: 'an_0123456789abcdef0123456789abcdef',
  ownerId: principal.userId,
  idempotencyKey: 'dataset-key-123',
  fingerprint: 'fingerprint',
  kind: 'occurrence' as const,
  format: 'shapefile' as const,
  status: 'collecting' as const,
  shapefileBasename: undefined,
  uploadIds: [],
  createdAt: '2026-08-31T12:00:00.000Z',
  expiresAt: '2026-08-31T13:00:00.000Z',
  completionClaimId: undefined,
  completionClaimExpiresAt: undefined,
};

const geoTiffZipDataset = {
  ...dataset,
  kind: 'predictor' as const,
  format: 'geotiff-zip' as const,
};

const createService = () => {
  const analysis = { find: vi.fn(async () => ({ status: 'draft' })) };
  const repository = {
    create: vi.fn(async (value) => ({ dataset: value, replayed: false })),
    publicDataset: vi.fn((value) => value),
    findOwned: vi.fn(async () => dataset),
    uploads: vi.fn(async () => []),
    registerFile: vi.fn(async (_dataset, upload) => upload),
    findUploadOwned: vi.fn(),
    completeFile: vi.fn(),
    completeDataset: vi.fn(),
    claimCompletion: vi.fn(),
    attach: vi.fn(),
    attached: vi.fn(),
    markReady: vi.fn(),
    abortDataset: vi.fn(),
    deleteDataset: vi.fn(),
    deleteUpload: vi.fn(),
    due: vi.fn(),
    sessions: vi.fn(async () => []),
  };
  const storage = {
    createMultipart: vi.fn(),
    presignPut: vi.fn(async () => 'https://storage.test/upload'),
    cleanupUpload: vi.fn(),
    completeMultipart: vi.fn(),
    head: vi.fn(),
  };

  return {
    analysis,
    repository,
    storage,
    service: new UploadService(
      analysis as never,
      repository as never,
      storage as never,
    ),
  };
};

describe('UploadService', () => {
  it('creates a dataset with scoped idempotency', async () => {
    const { analysis, repository, service } = createService();

    await expect(
      service.createDataset(principal, dataset.analysisId, 'dataset-key-123', {
        kind: 'occurrence',
        format: 'csv',
      }),
    ).resolves.toMatchObject({
      dataset: { status: 'collecting' },
      replayed: false,
    });
    expect(repository.create).toHaveBeenCalledOnce();
    expect(analysis.find).not.toHaveBeenCalled();
  });

  it('rejects invalid dataset kind and format combinations', async () => {
    const { service } = createService();

    await expect(
      service.createDataset(principal, dataset.analysisId, 'dataset-key-123', {
        kind: 'predictor',
        format: 'csv',
      }),
    ).rejects.toMatchObject({ statusCode: 400, code: 'VALIDATION_FAILED' });
  });

  it('accepts GeoPackage occurrences and GeoTIFF ZIP predictor datasets', async () => {
    const { service } = createService();

    await expect(
      service.createDataset(principal, dataset.analysisId, 'dataset-key-gpkg', {
        kind: 'occurrence',
        format: 'gpkg',
      }),
    ).resolves.toMatchObject({ dataset: { format: 'gpkg' } });
    await expect(
      service.createDataset(principal, dataset.analysisId, 'dataset-key-zip', {
        kind: 'predictor',
        format: 'geotiff-zip',
      }),
    ).resolves.toMatchObject({ dataset: { format: 'geotiff-zip' } });
  });

  it('passes an attached replacement target into the atomic dataset reservation', async () => {
    const { repository, service } = createService();
    await service.createDataset(
      principal,
      dataset.analysisId,
      'replacement-key-123',
      {
        kind: 'occurrence',
        format: 'csv',
        replaceDatasetId: dataset.id,
      },
    );
    expect(repository.create).toHaveBeenCalledWith(
      expect.objectContaining({ replaceDatasetId: dataset.id }),
      expect.any(Number),
    );
  });

  it('returns sanitized active upload metadata without storage capabilities', async () => {
    const { repository, service } = createService();
    repository.sessions.mockResolvedValue([
      { ...dataset, replaceDatasetId: null },
    ] as never);
    repository.uploads.mockResolvedValue([
      {
        id: 'up_0123456789abcdef0123456789abcdef',
        originalName: 'occurrences.csv',
        size: 1024,
        sha256: 'a'.repeat(64),
        contentType: 'text/csv',
        component: undefined,
        multipartUploadId: undefined,
        objectKey: 'private/object/key',
        status: 'pending',
      },
    ] as never);
    const result = await service.activeUploads(principal, dataset.analysisId);
    expect(result[0]).toMatchObject({
      id: dataset.id,
      files: [{ originalName: 'occurrences.csv' }],
    });
    expect(result[0]).not.toHaveProperty('objectKey');
    expect(result[0]?.files[0]).not.toHaveProperty('objectKey');
  });

  it('requires a declared Shapefile component matching the file extension', async () => {
    const { service } = createService();

    await expect(
      service.addFile(principal, dataset.analysisId, dataset.id, {
        originalName: 'occurrences.zip',
        size: 1024,
        sha256: 'a'.repeat(64),
        component: 'shp',
      }),
    ).rejects.toMatchObject({ statusCode: 400, code: 'VALIDATION_FAILED' });
  });

  it('creates a direct single-file upload for a valid Shapefile component', async () => {
    const { service } = createService();

    await expect(
      service.addFile(principal, dataset.analysisId, dataset.id, {
        originalName: 'occurrences.shp',
        size: 1024,
        sha256: 'a'.repeat(64),
        component: 'shp',
      }),
    ).resolves.toMatchObject({
      multipart: false,
      uploadUrl: 'https://storage.test/upload',
    });
  });

  it('enforces GeoTIFF archive extension, content type, and compressed-size limits', async () => {
    const { repository, service } = createService();
    repository.findOwned.mockResolvedValue(geoTiffZipDataset as never);

    await expect(
      service.addFile(principal, dataset.analysisId, dataset.id, {
        originalName: 'predictor.zip',
        size: 1024,
        sha256: 'a'.repeat(64),
        contentType: 'application/zip',
      }),
    ).resolves.toMatchObject({ multipart: false });
    await expect(
      service.addFile(principal, dataset.analysisId, dataset.id, {
        originalName: 'predictor.tif',
        size: 1024,
        sha256: 'a'.repeat(64),
      }),
    ).rejects.toMatchObject({ statusCode: 400, code: 'VALIDATION_FAILED' });
    await expect(
      service.addFile(principal, dataset.analysisId, dataset.id, {
        originalName: 'predictor.zip',
        size: 501 * 1024 * 1024,
        sha256: 'a'.repeat(64),
      }),
    ).rejects.toMatchObject({ statusCode: 400, code: 'VALIDATION_FAILED' });
  });

  it('stores a GeoTIFF subset description only for GeoTIFF predictors', async () => {
    const { repository, service } = createService();
    const derivation = {
      kind: 'geotiff-subset' as const,
      original: { name: 'bio1.tif', size: 9_000_000, sha256: 'b'.repeat(64) },
      window: {
        row: 967,
        rows: 167,
        column: 0,
        columns: 8640,
        width: 8640,
        height: 3600,
      },
      originalBounds: [-180, -60, 180, 90] as [number, number, number, number],
      coveredBufferKm: 250,
    };
    repository.findOwned.mockResolvedValue({
      ...dataset,
      kind: 'predictor',
      format: 'geotiff',
    } as never);

    await service.addFile(principal, dataset.analysisId, dataset.id, {
      originalName: 'bio1.tif',
      size: 700_000,
      sha256: 'a'.repeat(64),
      derivation,
    });
    expect(repository.registerFile).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ derivation }),
      undefined,
      expect.any(Number),
    );

    repository.findOwned.mockResolvedValue(geoTiffZipDataset as never);
    await expect(
      service.addFile(principal, dataset.analysisId, dataset.id, {
        originalName: 'predictor.zip',
        size: 1024,
        sha256: 'a'.repeat(64),
        derivation,
      }),
    ).rejects.toMatchObject({ statusCode: 400, code: 'VALIDATION_FAILED' });
  });

  it('rejects an atomically detected mismatched Shapefile basename', async () => {
    const { repository, service } = createService();
    repository.registerFile.mockResolvedValue('invalid_basename');

    await expect(
      service.addFile(principal, dataset.analysisId, dataset.id, {
        originalName: 'different.shp',
        size: 1024,
        sha256: 'a'.repeat(64),
        component: 'shp',
      }),
    ).rejects.toMatchObject({ statusCode: 400, code: 'VALIDATION_FAILED' });
  });

  it('masks another owner dataset as not found', async () => {
    const { repository, service } = createService();
    repository.findOwned.mockResolvedValueOnce(undefined as never);

    await expect(
      service.addFile(principal, dataset.analysisId, dataset.id, {
        originalName: 'occurrences.shp',
        size: 1024,
        sha256: 'a'.repeat(64),
        component: 'shp',
      }),
    ).rejects.toMatchObject({ statusCode: 404, code: 'NOT_FOUND' });
  });

  it('requires all Shapefile components before completing a dataset', async () => {
    const { repository, service } = createService();
    repository.claimCompletion.mockResolvedValue('incomplete');

    await expect(
      service.completeDataset(principal, dataset.analysisId, dataset.id),
    ).rejects.toMatchObject({ statusCode: 400, code: 'VALIDATION_FAILED' });
  });

  it('moves an analysis to ready only after required attached inputs exist', async () => {
    const { repository, service } = createService();
    repository.markReady.mockResolvedValue({
      status: 'ready',
      analysis: JSON.stringify({
        id: dataset.analysisId,
        status: 'ready',
        displayName: null,
        createdAt: dataset.createdAt,
        updatedAt: dataset.createdAt,
        expiresAt: '2026-09-02T12:00:00.000Z',
        expiredAt: null,
        failure: null,
      }),
    });

    await expect(
      service.completeInputs(principal, dataset.analysisId, 2),
    ).resolves.toMatchObject({ status: 'ready' });
  });

  it('rejects input completion when the occurrence/predictor set is incomplete', async () => {
    const { repository, service } = createService();
    repository.markReady.mockResolvedValue('incomplete');

    await expect(
      service.completeInputs(principal, dataset.analysisId, 2),
    ).rejects.toMatchObject({ statusCode: 400, code: 'VALIDATION_FAILED' });
  });

  it('cleans storage and Redis sessions after aborting a dataset', async () => {
    const { repository, storage, service } = createService();
    const upload = {
      id: 'up_0123456789abcdef0123456789abcdef',
      datasetId: dataset.id,
      analysisId: dataset.analysisId,
      ownerId: principal.userId,
      objectKey: 'analyses/example',
      originalName: 'occurrences.shp',
      size: 1024,
      sha256: 'a'.repeat(64),
      contentType: undefined,
      format: 'shapefile' as const,
      kind: 'occurrence' as const,
      component: 'shp' as const,
      multipartUploadId: undefined,
      status: 'pending' as const,
    };
    repository.abortDataset.mockResolvedValue(dataset);
    repository.uploads.mockResolvedValue([upload] as never);

    await service.abortDataset(principal, dataset.analysisId, dataset.id);

    expect(storage.cleanupUpload).toHaveBeenCalledWith(
      upload.objectKey,
      undefined,
    );
    expect(repository.deleteUpload).toHaveBeenCalledWith(upload.id);
    expect(repository.deleteDataset).toHaveBeenCalledWith(dataset);
  });
});
