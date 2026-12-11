import { Injectable } from '@nestjs/common';
import { createHash, randomBytes } from 'node:crypto';
import type {
  Analysis,
  AnalysisFailure,
  AnalysisStatus,
  CreateAnalysisRequest,
  IdempotencyKey,
  Principal,
  QueueAnalysisRequest,
  RenameAnalysisRequest,
} from '@ecosuitability/contracts';
import { ApiException } from '../platform/errors/api.exception';
import { AnalysisRepository } from './analysis.repository';
import { AnalysisQueueService } from './analysis-queue.service';
import type { StoredAnalysis } from './analysis.types';

const retentionMs = 48 * 60 * 60 * 1000;

const retentionSeconds = retentionMs / 1000;

const processingRetentionMs = 48 * 60 * 60 * 1000;

const transitionRules: Record<AnalysisStatus, AnalysisStatus[]> = {
  draft: ['uploading', 'cancelled'],
  uploading: ['ready', 'cancelled'],
  ready: ['queued', 'cancelled'],
  queued: ['running', 'cancelled'],
  running: ['succeeded', 'failed', 'queued', 'cancelling'],
  cancelling: ['cancelled'],
  succeeded: [],
  failed: [],
  cancelled: [],
  expired: [],
};

type CreateAnalysisResult = {
  analysis: Analysis;
  replayed: boolean;
};

@Injectable()
export class AnalysisService {
  public constructor(
    private readonly repository: AnalysisRepository,
    private readonly queue: AnalysisQueueService,
  ) {}

  public async create(
    principal: Principal,
    idempotencyKey: IdempotencyKey,
    request: CreateAnalysisRequest,
  ): Promise<CreateAnalysisResult> {
    const now = new Date();
    const analysis: StoredAnalysis = {
      id: `an_${randomBytes(16).toString('hex')}`,
      ownerId: principal.userId,
      idempotencyKey,
      status: 'draft',
      displayName: request.displayName ?? null,
      inputRevision: 0,
      configurationRevision: 0,
      createdAt: now.toISOString(),
      updatedAt: now.toISOString(),
      expiresAt: new Date(now.getTime() + retentionMs).toISOString(),
      expiredAt: null,
      queuedAt: null,
      startedAt: null,
      completedAt: null,
      cancelledAt: null,
      failure: null,
      occurrenceDatasetId: undefined,
      progress: null,
      execution: null,
    };
    const result = await this.repository.create(
      { analysis, fingerprint: this.fingerprint(request) },
      retentionSeconds,
    );

    if (result === 'conflict') {
      throw new ApiException(
        409,
        'CONFLICT',
        'The idempotency key was already used for a different request.',
      );
    }

    return {
      analysis: this.publicAnalysis(result.analysis),
      replayed: result.replayed,
    };
  }

  public async find(
    principal: Principal,
    analysisId: string,
  ): Promise<Analysis> {
    const analysis = await this.repository.findOwned(
      analysisId,
      principal.userId,
    );

    if (!analysis) {
      throw this.notFound();
    }

    return this.publicAnalysis(analysis);
  }

  public async rename(
    principal: Principal,
    analysisId: string,
    request: RenameAnalysisRequest,
  ): Promise<Analysis> {
    const result = await this.repository.rename(
      analysisId,
      principal.userId,
      request.displayName,
    );

    if (result === 'missing') {
      throw this.notFound();
    }

    if (result === 'invalid') {
      throw new ApiException(
        409,
        'CONFLICT',
        'An expired analysis can no longer be renamed.',
      );
    }

    return this.publicAnalysis(result);
  }

  public async cancel(
    principal: Principal,
    analysisId: string,
    expectedStatus?: AnalysisStatus,
  ): Promise<Analysis> {
    const existing = await this.repository.findOwned(
      analysisId,
      principal.userId,
    );

    if (!existing) {
      throw this.notFound();
    }

    if (existing.status === 'cancelled' || existing.status === 'cancelling') {
      return this.publicAnalysis(existing);
    }

    if (expectedStatus && existing.status !== expectedStatus) {
      throw new ApiException(
        409,
        'CONFLICT',
        'The analysis state changed. Reload before cancelling.',
      );
    }

    const result = await this.repository.cancel(analysisId, principal.userId);

    if (result === 'missing') {
      throw this.notFound();
    }

    if (result === 'invalid') {
      throw new ApiException(
        409,
        'CONFLICT',
        'The analysis cannot be cancelled in its current state.',
      );
    }

    if (existing.status === 'queued') {
      try {
        await this.queue.remove(analysisId);
      } catch {
        // The lifecycle transition is authoritative; outbox reconciliation prevents execution.
      }
    }

    return this.publicAnalysis(result);
  }

  public async queueAnalysis(
    principal: Principal,
    analysisId: string,
    expected?: QueueAnalysisRequest,
  ): Promise<Analysis> {
    const now = new Date();
    const processingExpiresAt = new Date(now.getTime() + processingRetentionMs);
    const result = expected
      ? await this.repository.queue(
          analysisId,
          principal.userId,
          processingExpiresAt,
          expected,
        )
      : await this.repository.queue(
          analysisId,
          principal.userId,
          processingExpiresAt,
        );

    if (result === 'missing') {
      throw this.notFound();
    }

    if (result === 'invalid') {
      throw new ApiException(
        409,
        'CONFLICT',
        'The analysis cannot be queued in its current state.',
      );
    }

    if (result === 'configuration_required') {
      throw new ApiException(
        409,
        'CONFLICT',
        'A valid analysis configuration is required before queueing.',
      );
    }

    if (result === 'preflight_required') {
      throw new ApiException(
        409,
        'CONFLICT',
        'A successful preflight for the current revisions is required before queueing.',
      );
    }

    if (result === 'stale') {
      throw new ApiException(
        409,
        'CONFLICT',
        'The inputs or configuration changed. Reload the review before queueing.',
      );
    }

    return this.publicAnalysis(result);
  }

  public async transitionInternal(
    analysisId: string,
    ownerId: string,
    status: AnalysisStatus,
    failure: AnalysisFailure | null = null,
  ): Promise<Analysis> {
    const existing = await this.repository.findOwned(analysisId, ownerId);

    if (!existing) {
      throw this.notFound();
    }

    if (!transitionRules[existing.status].includes(status)) {
      throw new ApiException(
        409,
        'CONFLICT',
        'The analysis cannot transition to the requested state.',
      );
    }

    if ((status === 'failed') !== Boolean(failure)) {
      throw new ApiException(
        400,
        'VALIDATION_FAILED',
        'The request is invalid.',
      );
    }

    const result = await this.repository.transition({
      analysisId,
      ownerId,
      expectedStatuses: [existing.status],
      status,
      failure,
    });

    if (result === 'missing') {
      throw this.notFound();
    }

    if (result === 'invalid') {
      throw new ApiException(
        409,
        'CONFLICT',
        'The analysis state changed. Retry the operation.',
      );
    }

    return this.publicAnalysis(result);
  }

  private fingerprint(request: CreateAnalysisRequest): string {
    return createHash('sha256').update(JSON.stringify(request)).digest('hex');
  }

  private publicAnalysis(analysis: StoredAnalysis): Analysis {
    return {
      id: analysis.id,
      status: analysis.status,
      displayName: analysis.displayName,
      inputRevision: analysis.inputRevision,
      configurationRevision: analysis.configurationRevision,
      createdAt: analysis.createdAt,
      updatedAt: analysis.updatedAt,
      expiresAt: analysis.expiresAt,
      expiredAt: analysis.expiredAt,
      queuedAt: analysis.queuedAt,
      startedAt: analysis.startedAt,
      completedAt: analysis.completedAt,
      cancelledAt: analysis.cancelledAt,
      failure: analysis.failure,
      progress: analysis.progress,
      execution: analysis.execution,
    };
  }

  private notFound(): ApiException {
    return new ApiException(
      404,
      'NOT_FOUND',
      'The requested resource was not found.',
    );
  }
}
