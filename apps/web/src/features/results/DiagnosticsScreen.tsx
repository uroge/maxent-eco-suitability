'use client';

import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { analysisDiagnosticsResponseSchema } from '@ecosuitability/contracts';
import { Skeleton, cn } from '@ecosuitability/ui';
import { analysisKeys, useAnalysisApi } from '../analysis/api';
import { QueryStateAlert } from '../analysis/QueryStateAlert';
import {
  EvaluationDiagnostics,
  ImportanceDiagnostics,
  ResponseDiagnostics,
} from './DiagnosticPanels';

type Tab = 'evaluation' | 'importance' | 'responses';

type DiagnosticsScreenProps = {
  analysisId: string;
  tab: Tab;
};

export const DiagnosticsScreen: React.FC<DiagnosticsScreenProps> = ({ analysisId, tab }) => {
  const api = useAnalysisApi();
  const query = useQuery({
    queryKey: analysisKeys.diagnostics(analysisId),
    queryFn: () =>
      api.json(`/v1/analyses/${analysisId}/results/diagnostics`, analysisDiagnosticsResponseSchema),
  });
  const value = query.data?.diagnostics;

  return (
    <div className="mx-auto max-w-6xl px-5 py-8 sm:px-8 sm:py-10">
      <p className="text-label uppercase text-eyebrow">Model diagnostics</p>
      <h1 className="mt-2 font-serif text-heading-2 font-normal sm:text-heading-1">
        How well the model performs
      </h1>
      <p className="mt-2 max-w-2xl text-body text-muted-foreground">
        Evaluation scores, the predictors that drive the model, and how suitability responds to each
        one.
      </p>
      <nav className="mt-6 inline-flex gap-1 rounded-xl bg-muted p-1" aria-label="Diagnostic views">
        {(['evaluation', 'importance', 'responses'] as const).map((item) => (
          <Link
            key={item}
            href={`/analyses/${analysisId}/diagnostics?tab=${item}`}
            aria-current={item === tab ? 'page' : undefined}
            className={cn(
              'flex min-h-11 items-center rounded-lg px-4 text-sm font-medium capitalize text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus',
              item === tab && 'bg-surface font-semibold text-foreground shadow-card'
            )}
          >
            {item}
          </Link>
        ))}
      </nav>
      {query.isPending ? <Skeleton className="mt-6 h-80 w-full" /> : null}
      {query.isError ? (
        <div className="mt-6">
          <QueryStateAlert
            error={query.error}
            title="Diagnostics unavailable"
            onRetry={() => void query.refetch()}
          />
        </div>
      ) : null}
      {value && tab === 'evaluation' ? <EvaluationDiagnostics metrics={value.metrics} /> : null}
      {value && tab === 'importance' ? (
        <ImportanceDiagnostics importance={value.importance} />
      ) : null}
      {value && tab === 'responses' ? <ResponseDiagnostics curves={value.responseCurves} /> : null}
    </div>
  );
};
