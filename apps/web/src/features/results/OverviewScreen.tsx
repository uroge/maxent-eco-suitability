'use client';

import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import {
  analysisDiagnosticsResponseSchema,
  analysisResultOverviewResponseSchema,
} from '@ecosuitability/contracts';
import { InfoHelp, Button, Card, Skeleton } from '@ecosuitability/ui';
import { analysisHelp } from '../analysis/analysis-help';
import { analysisKeys, useAnalysisApi } from '../analysis/api';
import { QueryStateAlert } from '../analysis/QueryStateAlert';
import { studyAreaLabel } from '../setup/study-area-labels';
import { PreparationSummary } from '../analysis/PreparationSummary';
import { ImportanceBars } from './ImportanceBars';
import { MetricCard } from './MetricCard';
import { aucInterpretation } from './metric-interpretation';
import { featuredResponseCurve } from './importance-ranking';
import { ResponseCurveChart } from './ResponseCurveChart';
import { ResultMapPreview } from './ResultMapPreview';

const formatMetric = (value: number): string => value.toFixed(3);

export const OverviewScreen: React.FC<{ analysisId: string }> = ({ analysisId }) => {
  const api = useAnalysisApi();
  const overview = useQuery({
    queryKey: analysisKeys.overview(analysisId),
    queryFn: () =>
      api.json(`/v1/analyses/${analysisId}/results/overview`, analysisResultOverviewResponseSchema),
  });
  const diagnostics = useQuery({
    queryKey: analysisKeys.diagnostics(analysisId),
    queryFn: () =>
      api.json(`/v1/analyses/${analysisId}/results/diagnostics`, analysisDiagnosticsResponseSchema),
  });
  const value = overview.data?.overview;
  const importance = diagnostics.data?.diagnostics.importance;
  const topCurve = diagnostics.data
    ? featuredResponseCurve(
        diagnostics.data.diagnostics.importance.variables,
        diagnostics.data.diagnostics.responseCurves.curves
      )
    : undefined;
  return (
    <div className="mx-auto max-w-7xl px-5 py-8 sm:px-8 sm:py-10">
      {overview.isError ? (
        <QueryStateAlert
          error={overview.error}
          title="Result overview unavailable"
          onRetry={() => void overview.refetch()}
        />
      ) : null}
      {value ? (
        <>
          <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <p className="text-label uppercase text-eyebrow">Model summary</p>
              <h1 className="mt-2 font-serif text-heading-2 font-normal sm:text-heading-1">
                <em>{value.displayName ?? value.configuration.speciesName}</em>
              </h1>
              <p className="mt-2 text-sm text-muted-foreground">
                {aucInterpretation(value.metrics.auc.mean).label} · AUC{' '}
                {formatMetric(value.metrics.auc.mean)}{' '}
                {value.metrics.method === 'k-fold'
                  ? `across ${value.metrics.folds} folds`
                  : 'on one held-out split'}{' '}
                · {value.validation.acceptedOccurrences.toLocaleString()} accepted occurrences
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                Completed {new Date(value.completedAt).toLocaleString()} · results expire{' '}
                {new Date(value.resultExpiresAt).toLocaleString()}
              </p>
            </div>
            <Button asChild variant="outline">
              <Link href={`/analyses/${analysisId}/map`}>
                Explore map
                <ArrowRight aria-hidden="true" size={16} />
              </Link>
            </Button>
          </div>
          <Card className="relative mt-7 overflow-hidden">
            <ResultMapPreview analysisId={analysisId} />
            <Button asChild className="absolute right-3 top-3 z-10" size="sm" variant="floating">
              <Link href={`/analyses/${analysisId}/map`}>Open full map</Link>
            </Button>
          </Card>
          <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <MetricCard
              help={analysisHelp.meanAuc}
              label="Mean AUC"
              note={aucInterpretation(value.metrics.auc.mean).label}
              tone={aucInterpretation(value.metrics.auc.mean).tone}
              value={formatMetric(value.metrics.auc.mean)}
            />
            <MetricCard
              help={analysisHelp.aucSpread}
              label="AUC standard deviation"
              note={
                value.metrics.method === 'k-fold'
                  ? `across ${value.metrics.folds} folds`
                  : 'single held-out split'
              }
              value={formatMetric(value.metrics.auc.standardDeviation)}
            />
            <MetricCard
              help={analysisHelp.threshold}
              label="Threshold"
              note="maximum sensitivity + specificity"
              value={formatMetric(value.metrics.threshold.threshold)}
            />
            <MetricCard
              help={analysisHelp.accepted}
              label="Records used"
              note={`${value.validation.deduplicatedOccurrences} duplicates removed`}
              value={value.validation.acceptedOccurrences.toLocaleString()}
            />
          </div>
          <Card className="mt-6 p-6">
            <h2 className="text-heading-3">Occurrence validation</h2>
            <dl className="mt-4 grid gap-4 text-sm sm:grid-cols-2 lg:grid-cols-5 [&_dd]:mt-1 [&_dd]:font-mono [&_dd]:text-xl [&_dd]:font-medium">
              <div>
                <dt className="text-muted-foreground">Accepted</dt>
                <dd>{value.validation.acceptedOccurrences}</dd>
              </div>
              <div>
                <dt className="text-muted-foreground">
                  Duplicates removed{' '}
                  <InfoHelp label="Duplicates removed">{analysisHelp.duplicates}</InfoHelp>
                </dt>
                <dd>{value.validation.deduplicatedOccurrences}</dd>
              </div>
              <div>
                <dt className="text-muted-foreground">
                  Invalid coordinates{' '}
                  <InfoHelp label="Invalid coordinates">{analysisHelp.invalidCoordinates}</InfoHelp>
                </dt>
                <dd>{value.validation.invalidCoordinateOccurrences}</dd>
              </div>
              <div>
                <dt className="text-muted-foreground">
                  Uncovered <InfoHelp label="Uncovered">{analysisHelp.uncovered}</InfoHelp>
                </dt>
                <dd>{value.validation.uncoveredOccurrences}</dd>
              </div>
              <div>
                <dt className="text-muted-foreground">
                  Coverage <InfoHelp label="Coverage">{analysisHelp.coverage}</InfoHelp>
                </dt>
                <dd>{value.validation.coveragePercent.toFixed(1)}%</dd>
              </div>
            </dl>
          </Card>
          {value.preparation ? (
            <Card className="mt-6 p-6">
              <PreparationSummary preparation={value.preparation} />
            </Card>
          ) : null}
          <div className="mt-6 grid gap-6 lg:grid-cols-[1.4fr_1fr]">
            <Card className="p-6">
              <h2 className="text-heading-3">
                Variable importance{' '}
                <InfoHelp label="Variable importance">{analysisHelp.importance}</InfoHelp>
              </h2>
              <div className="mt-5">
                {importance ? (
                  <ImportanceBars variables={importance.variables} />
                ) : (
                  <Skeleton className="h-32 w-full" />
                )}
              </div>
              {topCurve ? (
                <div className="mt-8 border-t border-border pt-6">
                  <h3 className="text-sm font-semibold">
                    Response · <span className="font-mono text-data">{topCurve.variable}</span>{' '}
                    <InfoHelp label="Response curve">{analysisHelp.response}</InfoHelp>
                  </h3>
                  <div className="mt-3">
                    <ResponseCurveChart curve={topCurve} />
                  </div>
                </div>
              ) : null}
            </Card>
            <Card className="p-6">
              <h2 className="text-heading-3">Frozen configuration</h2>
              <dl className="mt-4 space-y-3 text-sm [&_dd]:mt-0.5 [&_dd]:font-medium">
                <div>
                  <dt className="text-muted-foreground">
                    Evaluation <InfoHelp label="Evaluation">{analysisHelp.evaluation}</InfoHelp>
                  </dt>
                  <dd>
                    {value.metrics.method === 'k-fold'
                      ? `${value.metrics.folds} folds`
                      : 'Held-out train/test split'}
                  </dd>
                </div>
                <div>
                  <dt className="text-muted-foreground">Species</dt>
                  <dd>{value.configuration.speciesName}</dd>
                </div>
                <div>
                  <dt className="text-muted-foreground">
                    Occurrence source{' '}
                    <InfoHelp label="Occurrence source">
                      The file format used for the observation locations.
                    </InfoHelp>
                  </dt>
                  <dd>{value.configuration.occurrence.format}</dd>
                </div>
                <div>
                  <dt className="text-muted-foreground">
                    Predictors <InfoHelp label="Predictors">{analysisHelp.predictor}</InfoHelp>
                  </dt>
                  <dd>
                    {value.configuration.predictors
                      .map((item) => `${item.variableName} (${item.type})`)
                      .join(', ')}
                  </dd>
                </div>
                <div>
                  <dt className="text-muted-foreground">
                    Study area <InfoHelp label="Study area">{analysisHelp.studyArea}</InfoHelp>
                  </dt>
                  <dd>{studyAreaLabel(value.configuration.studyArea)}</dd>
                </div>
                <div>
                  <dt className="text-muted-foreground">
                    Input policies{' '}
                    <InfoHelp label="Input policies">
                      The saved rules for handling invalid locations and missing environmental
                      values.
                    </InfoHelp>
                  </dt>
                  <dd>
                    {value.configuration.inputValidation?.coordinatePolicy ?? 'reject-all'} ·{' '}
                    {value.configuration.inputValidation?.coveragePolicy ?? 'require-all'} ·{' '}
                    {value.configuration.inputValidation?.minimumCoveragePercent ?? 100}%
                  </dd>
                </div>
                <div>
                  <dt className="text-muted-foreground">
                    Feature classes{' '}
                    <InfoHelp label="Feature classes">{analysisHelp.features}</InfoHelp>
                  </dt>
                  <dd>{value.configuration.model.featureClasses.join(', ')}</dd>
                </div>
                <div>
                  <dt className="text-muted-foreground">
                    Terrain <InfoHelp label="Terrain">{analysisHelp.terrain}</InfoHelp>
                  </dt>
                  <dd>
                    {value.configuration.visualization.terrain
                      ? 'Requested from confirmed elevation predictor'
                      : 'Disabled'}
                  </dd>
                </div>
                <div>
                  <dt className="text-muted-foreground">
                    Background points{' '}
                    <InfoHelp label="Background points">{analysisHelp.background}</InfoHelp>
                  </dt>
                  <dd>{value.configuration.background.pointCount.toLocaleString()}</dd>
                </div>
                <div>
                  <dt className="text-muted-foreground">
                    Regularization{' '}
                    <InfoHelp label="Regularization">{analysisHelp.regularization}</InfoHelp>
                  </dt>
                  <dd>{value.configuration.model.regularizationMultiplier}</dd>
                </div>
                <div>
                  <dt className="text-muted-foreground">
                    Seed <InfoHelp label="Seed">{analysisHelp.seed}</InfoHelp>
                  </dt>
                  <dd className="font-mono">{value.configuration.seed}</dd>
                </div>
              </dl>
            </Card>
          </div>
          {diagnostics.isError ? (
            <div className="mt-6">
              <QueryStateAlert
                error={diagnostics.error}
                title="Importance data unavailable"
                onRetry={() => void diagnostics.refetch()}
              />
            </div>
          ) : null}
        </>
      ) : !overview.isError ? (
        <Skeleton className="h-72 w-full" />
      ) : null}
    </div>
  );
};
