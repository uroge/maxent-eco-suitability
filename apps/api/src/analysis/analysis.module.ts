import { Module } from '@nestjs/common';
import { BullModule } from '@nestjs/bullmq';
import { ConfigService } from '@nestjs/config';
import {
  analysisQueueName,
  analysisQueuePrefix,
} from '@ecosuitability/contracts';
import type { ApiEnvironment } from '../env';
import { AuthModule } from '../platform/auth/auth.module';
import { StorageModule } from '../storage/storage.module';
import { AnalysisController } from './analysis.controller';
import { AnalysisCleanupService } from './analysis-cleanup.service';
import { AnalysisExpiryService } from './analysis-expiry.service';
import { AnalysisRepository } from './analysis.repository';
import { AnalysisService } from './analysis.service';
import { AnalysisQueueService } from './analysis-queue.service';
import { DatasetRepository } from './dataset.repository';
import { UploadBatchController } from './upload-batch.controller';
import { UploadBatchService } from './upload-batch.service';
import { UploadController } from './upload.controller';
import { UploadExpiryService } from './upload-expiry.service';
import { UploadService } from './upload.service';
import { ResultService } from './result.service';
import { ConfigurationService } from './configuration.service';
import { InputsController } from './inputs.controller';
import { ValidationController } from './validation.controller';
import { ValidationService } from './validation.service';
import { MapController } from './map.controller';
import { MapService } from './map.service';
import { OperationIdempotencyService } from './operation-idempotency.service';

@Module({
  imports: [
    AuthModule,
    StorageModule,
    BullModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService<ApiEnvironment, true>) => {
        const redisUrl = new URL(config.getOrThrow('REDIS_URL'));
        return {
          connection: {
            host: redisUrl.hostname,
            port: Number(redisUrl.port || 6379),
            username: redisUrl.username || undefined,
            password: redisUrl.password || undefined,
            tls: redisUrl.protocol === 'rediss:' ? {} : undefined,
            maxRetriesPerRequest: null,
          },
          prefix: analysisQueuePrefix,
        };
      },
    }),
    BullModule.registerQueue({ name: analysisQueueName }),
  ],
  controllers: [
    AnalysisController,
    InputsController,
    MapController,
    UploadController,
    UploadBatchController,
    ValidationController,
  ],
  providers: [
    AnalysisRepository,
    AnalysisService,
    AnalysisQueueService,
    AnalysisExpiryService,
    AnalysisCleanupService,
    DatasetRepository,
    UploadService,
    UploadBatchService,
    UploadExpiryService,
    ResultService,
    ConfigurationService,
    ValidationService,
    MapService,
    OperationIdempotencyService,
  ],
  exports: [AnalysisService],
})
export class AnalysisModule {}
