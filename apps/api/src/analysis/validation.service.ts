import { Injectable } from '@nestjs/common';
import type {
  AnalysisInputProfile,
  AnalysisPreflight,
  Principal,
  RequestInputProfile,
  RequestPreflight,
} from '@ecosuitability/contracts';
import { validationPolicyVersion as policyVersion } from '@ecosuitability/contracts';
import { ApiException } from '../platform/errors/api.exception';
import { AnalysisQueueService } from './analysis-queue.service';
import { AnalysisRepository } from './analysis.repository';

@Injectable()
export class ValidationService {
  public constructor(
    private readonly repository: AnalysisRepository,
    private readonly queue: AnalysisQueueService,
  ) {}

  public async requestProfile(
    principal: Principal,
    analysisId: string,
    request: RequestInputProfile,
  ): Promise<AnalysisInputProfile> {
    const analysis = await this.owned(principal, analysisId);
    if (request.expectedInputRevision !== analysis.inputRevision) {
      throw this.conflict(
        'The inputs changed. Reload before requesting profiling.',
      );
    }
    if (analysis.status !== 'ready') {
      throw this.conflict('Complete the analysis inputs before profiling.');
    }
    const now = new Date().toISOString();
    const inputManifest = await this.repository.inputManifest(analysisId);
    const inputFingerprint = this.repository.inputFingerprint(inputManifest);
    const profile: AnalysisInputProfile = {
      analysisId: analysis.id,
      inputRevision: analysis.inputRevision,
      inputFingerprint,
      policyVersion,
      status: 'queued',
      progress: 0,
      checks: [],
      warnings: [],
      blockers: [],
      occurrence: {
        columns: [],
        layers: [],
        longitudeCandidates: [],
        latitudeCandidates: [],
        speciesCandidates: [],
        recordCount: null,
        duplicateCoordinateCount: null,
        crs: null,
        sources: [],
      },
      rasters: [],
      spatialPreview: null,
      createdAt: now,
      completedAt: null,
    };
    const updated = await this.repository.updateValidationState(
      analysisId,
      principal.userId,
      'inputProfile',
      profile,
    );
    if (typeof updated === 'string') {
      throw this.conflict('The inputs changed while profiling was requested.');
    }
    await this.queue.dispatchValidation(analysisId, 'inputProfile');
    return updated.inputProfile!;
  }

  public async profile(
    principal: Principal,
    analysisId: string,
  ): Promise<AnalysisInputProfile> {
    const analysis = await this.owned(principal, analysisId);
    if (!analysis.inputProfile) {
      throw this.notFound();
    }
    if (
      analysis.inputProfile.status === 'queued' ||
      analysis.inputProfile.status === 'running'
    ) {
      await this.repository.updateValidationState(
        analysisId,
        principal.userId,
        'inputProfile',
        analysis.inputProfile,
        true,
      );
    }
    return analysis.inputProfile;
  }

  public async requestPreflight(
    principal: Principal,
    analysisId: string,
    request: RequestPreflight,
  ): Promise<AnalysisPreflight> {
    const analysis = await this.owned(principal, analysisId);
    if (
      request.expectedInputRevision !== analysis.inputRevision ||
      request.expectedConfigurationRevision !==
        analysis.configurationRevision ||
      request.configurationFingerprint !== analysis.configurationFingerprint
    ) {
      throw this.conflict(
        'The inputs or configuration changed. Reload before preflight.',
      );
    }
    if (
      analysis.status !== 'ready' ||
      !analysis.configuration ||
      !analysis.configurationFingerprint ||
      analysis.configurationRevision < 1
    ) {
      throw this.conflict('Save a valid configuration before preflight.');
    }
    const now = new Date().toISOString();
    const inputManifest = await this.repository.inputManifest(analysisId);
    const inputFingerprint = this.repository.inputFingerprint(inputManifest);
    const preflight: AnalysisPreflight = {
      analysisId: analysis.id,
      inputRevision: analysis.inputRevision,
      configurationRevision: analysis.configurationRevision,
      inputFingerprint,
      configurationFingerprint: analysis.configurationFingerprint,
      policyVersion,
      status: 'queued',
      progress: 0,
      checks: [],
      warnings: [],
      blockers: [],
      createdAt: now,
      completedAt: null,
    };
    const updated = await this.repository.updateValidationState(
      analysisId,
      principal.userId,
      'preflight',
      preflight,
    );
    if (typeof updated === 'string') {
      throw this.conflict(
        'The configuration changed while preflight was requested.',
      );
    }
    await this.queue.dispatchValidation(analysisId, 'preflight');
    return updated.preflight!;
  }

  public async preflight(
    principal: Principal,
    analysisId: string,
  ): Promise<AnalysisPreflight> {
    const analysis = await this.owned(principal, analysisId);
    if (!analysis.preflight) {
      throw this.notFound();
    }
    if (
      analysis.preflight.status === 'queued' ||
      analysis.preflight.status === 'running'
    ) {
      await this.repository.updateValidationState(
        analysisId,
        principal.userId,
        'preflight',
        analysis.preflight,
        true,
      );
    }
    return analysis.preflight;
  }

  private async owned(principal: Principal, analysisId: string) {
    const analysis = await this.repository.findOwned(
      analysisId,
      principal.userId,
    );
    if (!analysis) {
      throw this.notFound();
    }
    return analysis;
  }

  private conflict(message: string): ApiException {
    return new ApiException(409, 'CONFLICT', message);
  }

  private notFound(): ApiException {
    return new ApiException(
      404,
      'NOT_FOUND',
      'The requested resource was not found.',
    );
  }
}
