'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { QueryStateAlert } from '../analysis/QueryStateAlert';
import { useAnalysis } from '../analysis/useAnalysis';
import { idempotencyKey, useAnalysisApi } from '../analysis/api';
import { RunSplash } from './RunSplash';

const active = new Set(['queued', 'running', 'cancelling']);

export const RunScreen: React.FC<{ analysisId: string }> = ({ analysisId }) => {
  const api = useAnalysisApi();
  const router = useRouter();
  const analysis = useAnalysis(analysisId, true);
  const [now, setNow] = useState(Date.now);
  const [cancelError, setCancelError] = useState<string>();
  const [cancelling, setCancelling] = useState(false);
  const status = analysis.data?.analysis.status;

  useEffect(() => {
    if (!status || !active.has(status)) {
      return;
    }

    const interval = window.setInterval(() => setNow(Date.now()), 1_000);

    return () => window.clearInterval(interval);
  }, [status]);

  useEffect(() => {
    if (status === 'succeeded') {
      router.replace(`/analyses/${analysisId}`);
    }
  }, [analysisId, router, status]);

  const value = analysis.data?.analysis;
  const start = value?.startedAt ?? value?.queuedAt;
  const elapsed = start ? Math.max(0, Math.floor((now - new Date(start).getTime()) / 1000)) : 0;

  const cancel = async (): Promise<void> => {
    if (!value) {
      return;
    }

    setCancelling(true);
    setCancelError(undefined);
    try {
      const body = { expectedStatus: value.status };
      const response = await api.request(`/v1/analyses/${analysisId}/cancel`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Idempotency-Key': idempotencyKey('cancel', analysisId, body),
        },
        body: JSON.stringify(body),
      });
      if (!response.ok) {
        throw new Error('Cancellation could not be requested. The run is still being monitored.');
      }
      await analysis.refetch();
    } catch (error) {
      setCancelError(error instanceof Error ? error.message : 'Cancellation failed.');
    } finally {
      setCancelling(false);
    }
  };

  const dataFailure =
    value?.failure?.code.startsWith('OCCURRENCE') || value?.failure?.code.startsWith('PREDICTOR');

  return (
    <RunSplash
      attempt={value?.progress?.attempt}
      cancelError={cancelError}
      cancelling={cancelling}
      elapsedSeconds={elapsed}
      failureGuidance={dataFailure ? 'data' : 'configuration'}
      failureMessage={value?.failure?.message}
      notice={
        analysis.isError ? (
          <QueryStateAlert
            title="Execution state unavailable"
            message="The run may still be active. Retry to resume monitoring."
            onRetry={() => void analysis.refetch()}
          />
        ) : null
      }
      onCancel={() => void cancel()}
      percent={value?.progress?.percent ?? 0}
      progressMessage={value?.progress?.message}
      stage={value?.progress?.stage}
      status={value?.status}
    />
  );
};
