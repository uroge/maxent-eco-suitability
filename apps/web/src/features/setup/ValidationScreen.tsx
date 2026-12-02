'use client';

import { useRef } from 'react';
import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { analysisInputProfileResponseSchema } from '@ecosuitability/contracts';
import { Alert, Button, Card, InlinePulse, Progress } from '@ecosuitability/ui';
import { QueryStateAlert } from '../analysis/QueryStateAlert';
import { responseError } from '@/lib/api-error';
import { analysisKeys, idempotencyKey, useAnalysisApi } from '../analysis/api';
import { useAnalysis } from '../analysis/useAnalysis';
import { SetupRail } from './SetupRail';
import { SetupShell } from './SetupShell';
import { ValidationProfileResults } from './ValidationProfileResults';

export const ValidationScreen: React.FC<{ analysisId: string }> = ({ analysisId }) => {
  const api = useAnalysisApi();
  const queryClient = useQueryClient();
  const retryKey = useRef(`input-profile-retry-${crypto.randomUUID()}`);
  const analysis = useAnalysis(analysisId);
  const profile = useQuery({
    queryKey: analysisKeys.profile(analysisId),
    queryFn: async () => {
      const response = await api.request(`/v1/analyses/${analysisId}/input-profile`);
      if (response.status === 404 && analysis.data) {
        const body = { expectedInputRevision: analysis.data.analysis.inputRevision };
        const created = await api.request(`/v1/analyses/${analysisId}/input-profile`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Idempotency-Key': idempotencyKey('input-profile', analysisId, body),
          },
          body: JSON.stringify(body),
        });
        if (!created.ok) {
          throw await responseError(created);
        }
        return analysisInputProfileResponseSchema.parse(await created.json());
      }
      if (!response.ok) {
        throw await responseError(response);
      }
      return analysisInputProfileResponseSchema.parse(await response.json());
    },
    enabled: Boolean(analysis.data),
    refetchInterval: (query) =>
      ['queued', 'running'].includes(query.state.data?.profile.status ?? '') ? 1_500 : false,
  });
  const value = profile.data?.profile;
  const stale = Boolean(
    value && analysis.data && value.inputRevision !== analysis.data.analysis.inputRevision
  );

  const retry = async (): Promise<void> => {
    if (analysis.data && (value?.status === 'failed' || stale)) {
      const body = { expectedInputRevision: analysis.data.analysis.inputRevision };
      const response = await api.request(`/v1/analyses/${analysisId}/input-profile`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Idempotency-Key': retryKey.current },
        body: JSON.stringify(body),
      });
      if (response.ok) {
        retryKey.current = `input-profile-retry-${crypto.randomUUID()}`;
      }
    }
    await queryClient.invalidateQueries({ queryKey: analysisKeys.profile(analysisId) });
    await profile.refetch();
  };

  const profiling = value && ['queued', 'running'].includes(value.status);

  return (
    <SetupShell
      analysisId={analysisId}
      current="validation"
      title="Check your data"
      description="Check what the app found in your files. If the locations and environmental maps look right, continue to Configuration."
    >
      <div className="flex flex-wrap items-start gap-8">
        <div className="flex min-w-0 flex-[999_1_34rem] flex-col gap-6">
          {profile.isError ? (
            <QueryStateAlert
              error={profile.error}
              title="Input profile unavailable"
              onRetry={() => void retry()}
            />
          ) : null}
          {!value && !profile.isError ? (
            <ProfileProgress title="Preparing input profile" progress={0}>
              This bounded worker job may wait behind another analysis.
            </ProfileProgress>
          ) : null}
          {profiling ? (
            <ProfileProgress title="Profiling inputs" progress={value.progress}>
              Revision {value.inputRevision}
            </ProfileProgress>
          ) : null}
          {stale ? (
            <Alert title="Profile out of date" variant="warning">
              This profile belongs to an older input revision. Refresh profiling before continuing.
              <Button className="ml-3" size="sm" variant="secondary" onClick={() => void retry()}>
                Refresh profile
              </Button>
            </Alert>
          ) : null}
          {value && !profiling ? (
            <ValidationProfileResults profile={value} onRetry={() => void retry()} />
          ) : null}
        </div>
        <aside className="flex flex-[1_1_18rem] flex-col gap-3 lg:sticky lg:top-0">
          <SetupRail
            action={(blocked) =>
              blocked ? (
                <Button disabled size="lg">
                  Configure analysis
                </Button>
              ) : (
                <Button asChild size="lg">
                  <Link href={`/analyses/${analysisId}/setup/configuration`}>
                    Configure analysis
                    <ArrowRight aria-hidden="true" size={16} />
                  </Link>
                </Button>
              )
            }
            checks={[
              {
                blockedReason: profile.isError
                  ? 'The profile could not be loaded. Retry above.'
                  : 'Profiling is still reading your files.',
                done: Boolean(value) && !profiling,
                label: 'Files profiled',
              },
              {
                blockedReason: 'Refresh the profile for your latest uploads.',
                done: !stale,
                label: 'Profile matches your latest uploads',
              },
              {
                blockedReason: 'Profiling failed. Retry, or edit your data.',
                done: value?.status !== 'failed',
                label: 'No profiling errors',
              },
            ]}
            readyNote="Mappings flagged above are confirmed in Configuration."
            title="Ready to configure"
          />
          <Button asChild variant="secondary">
            <Link href={`/analyses/${analysisId}/setup/data`}>Edit data</Link>
          </Button>
        </aside>
      </div>
    </SetupShell>
  );
};

const ProfileProgress: React.FC<React.PropsWithChildren<{ title: string; progress: number }>> = ({
  title,
  progress,
  children,
}) => (
  <Card className="p-6">
    <div className="flex items-center gap-3">
      <InlinePulse className="size-6 text-primary" />
      <div>
        <h2 className="text-heading-3">{title}</h2>
        <p className="text-sm text-muted-foreground">{children}</p>
      </div>
    </div>
    <Progress active className="mt-5" value={progress} />
  </Card>
);
