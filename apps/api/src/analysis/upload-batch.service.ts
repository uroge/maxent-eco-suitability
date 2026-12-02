import { Injectable } from '@nestjs/common';
import type {
  CreateUploadDatasetRequest,
  IdempotencyKey,
  Principal,
  UploadBatchCompleteRequest,
  UploadBatchCompleteResponse,
  UploadBatchCreateRequest,
  UploadBatchCreateResponse,
} from '@ecosuitability/contracts';
import { ApiException } from '../platform/errors/api.exception';
import { OperationIdempotencyService } from './operation-idempotency.service';
import { UploadService } from './upload.service';

type Failure = { status: 'failed'; error: { code: string; message: string } };

// The keys the web app derives for the single-dataset endpoints. Using the same keys means a
// dataset started in a batch replays, instead of repeating, when continued one call at a time.
const fileKey = (key: string, datasetId: string, sha256: string) =>
  `${key}-file-${datasetId.slice(-8)}-${sha256.toLowerCase().slice(0, 12)}` as IdempotencyKey;

const completeFileKey = (key: string, uploadId: string) =>
  `${key}-complete-${uploadId.slice(-8)}` as IdempotencyKey;

const attachKey = (key: string, datasetId: string) =>
  `${key}-attach-${datasetId.slice(-8)}` as IdempotencyKey;

/**
 * Runs the single-dataset upload operations for many datasets in one request. Each dataset gets
 * its own result, so one failure does not hide the others and a retry repeats only what failed.
 * Ownership, limits and checksums are those of the single-dataset operations.
 */
@Injectable()
export class UploadBatchService {
  public constructor(
    private readonly uploads: UploadService,
    private readonly operations: OperationIdempotencyService,
  ) {}

  public async create(
    principal: Principal,
    analysisId: string,
    request: UploadBatchCreateRequest,
  ): Promise<UploadBatchCreateResponse> {
    const results: UploadBatchCreateResponse['results'] = [];
    for (const item of request.datasets) {
      results.push(
        await this.isolate(async () => {
          const { idempotencyKey, files, ...datasetRequest } = item;
          const { dataset } = await this.uploads.createDataset(
            principal,
            analysisId,
            idempotencyKey as IdempotencyKey,
            datasetRequest satisfies CreateUploadDatasetRequest,
          );
          const created = [];
          for (const file of files) {
            created.push(
              await this.operations.execute(
                principal,
                analysisId,
                fileKey(idempotencyKey, dataset.id, file.sha256),
                'create-upload-file',
                { datasetId: dataset.id, ...file },
                () =>
                  this.uploads.addFile(principal, analysisId, dataset.id, file),
              ),
            );
          }
          return { status: 'created' as const, dataset, files: created };
        }),
      );
    }
    return { results };
  }

  public async complete(
    principal: Principal,
    analysisId: string,
    request: UploadBatchCompleteRequest,
  ): Promise<UploadBatchCompleteResponse> {
    const results: UploadBatchCompleteResponse['results'] = [];
    for (const item of request.datasets) {
      results.push(
        await this.isolate(async () => {
          for (const { uploadId, parts } of item.files) {
            await this.operations.execute(
              principal,
              analysisId,
              completeFileKey(item.idempotencyKey, uploadId),
              'complete-upload-file',
              { datasetId: item.datasetId, uploadId, parts },
              async () => {
                await this.uploads.completeFile(
                  principal,
                  analysisId,
                  item.datasetId,
                  uploadId,
                  { parts },
                );
                return null;
              },
            );
          }
          const dataset = await this.operations.execute(
            principal,
            analysisId,
            attachKey(item.idempotencyKey, item.datasetId),
            'complete-upload-dataset',
            { datasetId: item.datasetId },
            () =>
              this.uploads.completeDataset(
                principal,
                analysisId,
                item.datasetId,
              ),
          );
          return { status: 'completed' as const, dataset };
        }),
      );
    }
    return { results };
  }

  // Expected failures become that dataset's result; anything else fails the whole request, which
  // the client can retry because every completed step replays.
  private async isolate<T>(operation: () => Promise<T>): Promise<T | Failure> {
    try {
      return await operation();
    } catch (error) {
      if (error instanceof ApiException) {
        return {
          status: 'failed',
          error: { code: error.code, message: error.message },
        };
      }
      throw error;
    }
  }
}
