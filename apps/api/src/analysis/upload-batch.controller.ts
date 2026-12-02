import { Body, Controller, Param, Post, Req, UseGuards } from '@nestjs/common';
import type {
  UploadBatchCompleteRequest,
  UploadBatchCompleteResponse,
  UploadBatchCreateRequest,
  UploadBatchCreateResponse,
} from '@ecosuitability/contracts';
import {
  analysisIdSchema,
  uploadBatchCompleteRequestSchema,
  uploadBatchCreateRequestSchema,
} from '@ecosuitability/contracts';
import type { Request } from 'express';
import { AuthenticationGuard } from '../platform/auth/authentication.guard';
import type { AuthenticatedRequest } from '../platform/auth/authenticated-request';
import { AuthenticatedRateLimitGuard } from '../platform/rate-limit/authenticated-rate-limit.guard';
import { RateLimitCostOf } from '../platform/rate-limit/rate-limit-cost.decorator';
import { ZodValidationPipe } from '../platform/validation/zod-validation.pipe';
import { UploadBatchService } from './upload-batch.service';

// A batch replaces about four requests for each dataset, so it is charged one point for every
// four datasets. The body is validated later; an invalid one costs a single point.
const batchCost = (request: Request): number => {
  const datasets = (request.body as { datasets?: unknown } | undefined)
    ?.datasets;
  return Array.isArray(datasets)
    ? Math.ceil(Math.min(datasets.length, 20) / 4)
    : 1;
};

@Controller('analyses/:analysisId/upload-batches')
@UseGuards(AuthenticationGuard, AuthenticatedRateLimitGuard)
export class UploadBatchController {
  public constructor(private readonly batches: UploadBatchService) {}

  @Post()
  @RateLimitCostOf(batchCost)
  public async create(
    @Req() request: AuthenticatedRequest,
    @Param('analysisId', new ZodValidationPipe(analysisIdSchema))
    analysisId: string,
    @Body(new ZodValidationPipe(uploadBatchCreateRequestSchema))
    body: UploadBatchCreateRequest,
  ): Promise<UploadBatchCreateResponse> {
    return this.batches.create(request.principal!, analysisId, body);
  }

  @Post('complete')
  @RateLimitCostOf(batchCost)
  public async complete(
    @Req() request: AuthenticatedRequest,
    @Param('analysisId', new ZodValidationPipe(analysisIdSchema))
    analysisId: string,
    @Body(new ZodValidationPipe(uploadBatchCompleteRequestSchema))
    body: UploadBatchCompleteRequest,
  ): Promise<UploadBatchCompleteResponse> {
    return this.batches.complete(request.principal!, analysisId, body);
  }
}
