'use client';

import { useRef, useState } from 'react';
import Link from 'next/link';
import { Play } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  analysisConfigurationResponseSchema,
  analysisInputManifestResponseSchema,
  analysisInputProfileResponseSchema,
  analysisPreflightResponseSchema,
} from '@ecosuitability/contracts';
import { Alert, Button } from '@ecosuitability/ui';
import { ApiClientError } from '@/lib/api-error';
import { QueryStateAlert } from '../analysis/QueryStateAlert';
import { analysisKeys, idempotencyKey, useAnalysisApi } from '../analysis/api';
import { useAnalysis } from '../analysis/useAnalysis';
import { SetupRail } from './SetupRail';
import { SetupShell } from './SetupShell';
import { SetupSplitLayout } from './SetupSplitLayout';
import { PredictorAdvicePanel } from './PredictorAdvicePanel';
import { PreflightPanel, ReviewSummaryPanels, isPreflightPending } from './ReviewPanels';

export const ReviewScreen: React.FC<{ analysisId: string }> = ({ analysisId }) => {
  const api = useAnalysisApi();
  const router = useRouter();
  const queryClient = useQueryClient();
  const analysis = useAnalysis(analysisId);
  const [queueError, setQueueError] = useState<string>();
  const [queueing, setQueueing] = useState(false);
  const [applying, setApplying] = useState(false);
  const [adviceError, setAdviceError] = useState<string>();
  const preflightRetryKey = useRef(`preflight-retry-${crypto.randomUUID()}`);
  const inputs = useQuery({
    queryKey: analysisKeys.inputs(analysisId),
    queryFn: () =>
      api.json(`/v1/analyses/${analysisId}/inputs`, analysisInputManifestResponseSchema),
  });
  const profile = useQuery({
    queryKey: analysisKeys.profile(analysisId),
    queryFn: () =>
      api.json(`/v1/analyses/${analysisId}/input-profile`, analysisInputProfileResponseSchema),
  });
  const configuration = useQuery({
    queryKey: analysisKeys.configuration(analysisId),
    queryFn: () =>
      api.json(`/v1/analyses/${analysisId}/configuration`, analysisConfigurationResponseSchema),
  });
  const currentInputRevision = analysis.data?.analysis.inputRevision;

  const createPreflight = async (retry = false) => {
    if (!configuration.data?.fingerprint || currentInputRevision === undefined) {
      throw new Error('The current configuration is incomplete.');
    }
    const body = {
      expectedInputRevision: currentInputRevision,
      expectedConfigurationRevision: configuration.data.revision,
      configurationFingerprint: configuration.data.fingerprint,
    };
    const response = await api.request(`/v1/analyses/${analysisId}/preflight`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Idempotency-Key': retry
          ? preflightRetryKey.current
          : idempotencyKey('preflight', analysisId, body),
      },
      body: JSON.stringify(body),
    });
    if (!response.ok) {
      throw new Error('Authoritative preflight could not be queued.');
    }
    const parsed = analysisPreflightResponseSchema.parse(await response.json());
    if (retry) {
      preflightRetryKey.current = `preflight-retry-${crypto.randomUUID()}`;
    }
    return parsed;
  };

  const preflight = useQuery({
    queryKey: analysisKeys.preflight(analysisId),
    queryFn: async () => {
      const response = await api.request(`/v1/analyses/${analysisId}/preflight`);
      if (response.status === 404) {
        return createPreflight();
      }
      if (!response.ok) {
        throw new ApiClientError(
          response.status,
          'INVALID_RESPONSE',
          'Preflight could not be loaded.'
        );
      }
      const loaded = analysisPreflightResponseSchema.parse(await response.json());
      const stale =
        loaded.preflight.inputRevision !== currentInputRevision ||
        loaded.preflight.configurationRevision !== configuration.data?.revision ||
        loaded.preflight.configurationFingerprint !== configuration.data?.fingerprint;
      return stale ? createPreflight() : loaded;
    },
    enabled: Boolean(configuration.data?.fingerprint && currentInputRevision !== undefined),
    refetchInterval: (query) =>
      ['queued', 'running'].includes(query.state.data?.preflight.status ?? '') ? 1_500 : false,
  });
  const value = preflight.data?.preflight;
  const stale = Boolean(
    value &&
    (value.inputRevision !== currentInputRevision ||
      value.configurationRevision !== configuration.data?.revision ||
      value.configurationFingerprint !== configuration.data?.fingerprint)
  );

  const queue = async (): Promise<void> => {
    if (!value || value.status !== 'passed' || stale) {
      return;
    }
    setQueueing(true);
    setQueueError(undefined);
    const body = {
      expectedInputRevision: value.inputRevision,
      expectedConfigurationRevision: value.configurationRevision,
      configurationFingerprint: value.configurationFingerprint,
    };
    try {
      const response = await api.request(`/v1/analyses/${analysisId}/queue`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Idempotency-Key': idempotencyKey('queue', analysisId, body),
        },
        body: JSON.stringify(body),
      });
      if (!response.ok) {
        throw new Error(
          response.status === 409
            ? 'Inputs or configuration changed. Run preflight again before queueing.'
            : 'The analysis could not be queued. Retry without changing the validated snapshot.'
        );
      }
      await queryClient.invalidateQueries({ queryKey: ['analysis', analysisId] });
      router.push(`/analyses/${analysisId}/run`);
    } catch (error) {
      setQueueError(error instanceof Error ? error.message : 'The analysis could not be queued.');
      setQueueing(false);
    }
  };

  // Saving a new configuration revision makes the current preflight stale, so a new one starts.
  const applySuggestedPredictors = async (datasetIds: string[]): Promise<void> => {
    const saved = configuration.data;
    if (!saved?.configuration) {
      return;
    }
    setApplying(true);
    setAdviceError(undefined);
    const terrain = saved.configuration.visualization.terrain;
    const body = {
      expectedRevision: saved.revision,
      configuration: {
        ...saved.configuration,
        predictors: saved.configuration.predictors.filter((predictor) =>
          datasetIds.includes(predictor.datasetId)
        ),
        visualization: {
          terrain: terrain && datasetIds.includes(terrain.datasetId) ? terrain : null,
        },
      },
    };
    try {
      const response = await api.request(`/v1/analyses/${analysisId}/configuration`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          'Idempotency-Key': idempotencyKey('configuration', analysisId, body),
        },
        body: JSON.stringify(body),
      });
      if (!response.ok) {
        throw new Error('The configuration changed. Reload and try again.');
      }
      await queryClient.invalidateQueries({ queryKey: analysisKeys.configuration(analysisId) });
      await queryClient.invalidateQueries({ queryKey: analysisKeys.preflight(analysisId) });
    } catch (error) {
      setAdviceError(
        error instanceof Error ? error.message : 'The suggested predictors could not be saved.'
      );
    } finally {
      setApplying(false);
    }
  };

  const dependencyError =
    analysis.isError ||
    inputs.isError ||
    profile.isError ||
    configuration.isError ||
    preflight.isError;

  return (
    <SetupShell
      analysisId={analysisId}
      current="review"
      title="Review and queue"
      description="Check your files and settings before starting the analysis. Use Edit to make changes before queueing."
    >
      {dependencyError ? (
        <QueryStateAlert
          error={
            analysis.error ??
            inputs.error ??
            profile.error ??
            configuration.error ??
            preflight.error
          }
          title="Review data unavailable"
          onRetry={() => {
            void analysis.refetch();
            void inputs.refetch();
            void profile.refetch();
            void configuration.refetch();
            void preflight.refetch();
          }}
        />
      ) : null}
      <SetupSplitLayout
        rail={
          <>
            <SetupRail
              action={(blocked) => (
                <Button
                  disabled={blocked}
                  loading={queueing}
                  onClick={() => void queue()}
                  size="lg"
                >
                  {queueing ? 'Opening execution…' : 'Queue analysis'}
                  {queueing ? null : <Play aria-hidden="true" size={16} />}
                </Button>
              )}
              checks={[
                {
                  blockedReason: 'Preflight is checking your files and settings.',
                  done: !isPreflightPending(value),
                  label: 'Preflight finished',
                },
                {
                  blockedReason: 'Preflight could not finish. Retry it from the preflight panel.',
                  done: value?.status !== 'failed',
                  label: 'Preflight ran without errors',
                },
                {
                  blockedReason: 'A new preflight is being requested for your latest changes.',
                  done: !stale,
                  label: 'Preflight matches your latest changes',
                },
                {
                  blockedReason: 'Resolve the blocking issues listed in the preflight.',
                  done: value?.status === 'passed',
                  label: 'No blocking issues',
                },
              ]}
              readyNote="Queueing starts the run on the analysis worker."
              title="Ready to run"
            />
            <Button asChild variant="ghost">
              <Link href={`/analyses/${analysisId}/setup/configuration`}>Back</Link>
            </Button>
            <p className="px-1 text-xs leading-5 text-muted-foreground">
              Queueing freezes input revision{' '}
              <span className="font-mono">{value?.inputRevision ?? '—'}</span> and configuration
              revision <span className="font-mono">{value?.configurationRevision ?? '—'}</span>. You
              can edit your choices until then.
            </p>
          </>
        }
      >
        {queueError ? (
          <Alert title="The run was not queued" variant="destructive">
            {queueError}{' '}
            <Link className="underline" href={`/analyses/${analysisId}/setup/configuration`}>
              Edit configuration
            </Link>
          </Alert>
        ) : null}
        <ReviewSummaryPanels
          analysisId={analysisId}
          inputRevision={currentInputRevision}
          inputs={inputs.data}
          profile={profile.data}
          configuration={configuration.data}
        />
        <PreflightPanel
          analysisId={analysisId}
          preflight={value}
          stale={stale}
          onRetry={() => void createPreflight(true).then(() => preflight.refetch())}
        />
        {value?.predictorAdvice && !stale && configuration.data?.configuration ? (
          <PredictorAdvicePanel
            advice={value.predictorAdvice}
            configuration={configuration.data.configuration}
            applying={applying}
            error={adviceError}
            onApply={(datasetIds) => void applySuggestedPredictors(datasetIds)}
          />
        ) : null}
      </SetupSplitLayout>
    </SetupShell>
  );
};
