import Link from 'next/link';
import type {
  AnalysisConfigurationResponse,
  AnalysisInputManifestResponse,
  AnalysisInputProfileResponse,
  AnalysisPreflight,
  AnalysisCheckStatus,
} from '@ecosuitability/contracts';
import { Alert, Badge, Button, Card, Progress, InfoHelp } from '@ecosuitability/ui';
import { analysisHelp } from '../analysis/analysis-help';
import { studyAreaLabel } from './study-area-labels';
import { PreparationSummary } from '../analysis/PreparationSummary';

const list = (values: string[]): string => values.join(', ') || 'None';

type ReviewSummaryPanelsProps = {
  analysisId: string;
  inputRevision?: number;
  inputs?: AnalysisInputManifestResponse;
  profile?: AnalysisInputProfileResponse;
  configuration?: AnalysisConfigurationResponse;
};

export const ReviewSummaryPanels: React.FC<ReviewSummaryPanelsProps> = ({
  analysisId,
  inputRevision,
  inputs,
  profile,
  configuration,
}) => {
  const config = configuration?.configuration;
  return (
    <div className="grid gap-6 xl:grid-cols-2">
      <Card className="p-6 sm:p-7">
        <div className="flex justify-between gap-3">
          <h2 className="text-heading-3">Inputs and occurrence profile</h2>
          <Button asChild size="sm" variant="ghost">
            <Link href={`/analyses/${analysisId}/setup/data`}>Edit</Link>
          </Button>
        </div>
        <dl className="mt-5 grid gap-x-6 gap-y-4 text-sm sm:grid-cols-2 [&_dd]:mt-0.5 [&_dd]:font-medium [&_dd]:tabular-nums">
          <div>
            <dt className="text-muted-foreground">
              Input revision{' '}
              <InfoHelp label="Input revision">{analysisHelp.inputRevision}</InfoHelp>
            </dt>
            <dd>{inputRevision ?? '—'}</dd>
          </div>
          <div>
            <dt className="text-muted-foreground">Datasets</dt>
            <dd>{inputs?.inputs.datasets.length ?? '—'}</dd>
          </div>
          <div>
            <dt className="text-muted-foreground">
              Occurrence records{' '}
              <InfoHelp label="Occurrence records">{analysisHelp.occurrence}</InfoHelp>
            </dt>
            <dd>{profile?.profile.occurrence.recordCount ?? 'Unknown'}</dd>
          </div>
          <div>
            <dt className="text-muted-foreground">
              Duplicates reported{' '}
              <InfoHelp label="Duplicates reported">{analysisHelp.duplicates}</InfoHelp>
            </dt>
            <dd>{profile?.profile.occurrence.duplicateCoordinateCount ?? 'Pending mapping'}</dd>
          </div>
          <div className="sm:col-span-2">
            <dt className="text-muted-foreground">
              Occurrence CRS <InfoHelp label="Occurrence CRS">{analysisHelp.crs}</InfoHelp>
            </dt>
            <dd className="font-mono text-xs">{profile?.profile.occurrence.crs ?? 'Unknown'}</dd>
          </div>
          <div className="sm:col-span-2">
            <dt className="text-muted-foreground">
              Predictor files <InfoHelp label="Predictor files">{analysisHelp.predictor}</InfoHelp>
            </dt>
            <dd>
              {list(
                inputs?.inputs.datasets
                  .filter((entry) => entry.dataset.kind === 'predictor')
                  .flatMap((entry) => entry.files.map((file) => file.originalName)) ?? []
              )}
            </dd>
          </div>
        </dl>
      </Card>
      <Card className="p-6 sm:p-7">
        <div className="flex justify-between gap-3">
          <h2 className="text-heading-3">Configuration</h2>
          <Button asChild size="sm" variant="ghost">
            <Link href={`/analyses/${analysisId}/setup/configuration`}>Edit</Link>
          </Button>
        </div>
        {config ? (
          <dl className="mt-5 grid gap-x-6 gap-y-4 text-sm sm:grid-cols-2 [&_dd]:mt-0.5 [&_dd]:font-medium [&_dd]:tabular-nums">
            <div>
              <dt className="text-muted-foreground">Species</dt>
              <dd>{config.speciesName}</dd>
            </div>
            <div>
              <dt className="text-muted-foreground">
                Revision <InfoHelp label="Revision">{analysisHelp.configurationRevision}</InfoHelp>
              </dt>
              <dd>{configuration.revision}</dd>
            </div>
            <div>
              <dt className="text-muted-foreground">
                Predictors <InfoHelp label="Predictors">{analysisHelp.predictor}</InfoHelp>
              </dt>
              <dd>{config.predictors.length}</dd>
            </div>
            <div>
              <dt className="text-muted-foreground">
                Types <InfoHelp label="Types">{analysisHelp.predictorType}</InfoHelp>
              </dt>
              <dd>{list(config.predictors.map((item) => `${item.variableName}: ${item.type}`))}</dd>
            </div>
            <div>
              <dt className="text-muted-foreground">
                Study area <InfoHelp label="Study area">{analysisHelp.studyArea}</InfoHelp>
              </dt>
              <dd>{studyAreaLabel(config.studyArea)}</dd>
            </div>
            <div>
              <dt className="text-muted-foreground">
                Background <InfoHelp label="Background">{analysisHelp.background}</InfoHelp>
              </dt>
              <dd>{config.background.pointCount.toLocaleString()} random points</dd>
            </div>
            <div>
              <dt className="text-muted-foreground">
                Coordinates{' '}
                <InfoHelp label="Coordinates">
                  What happens when an observation has invalid coordinates.
                </InfoHelp>
              </dt>
              <dd>{config.inputValidation?.coordinatePolicy ?? 'reject-all'}</dd>
            </div>
            <div>
              <dt className="text-muted-foreground">
                Coverage{' '}
                <InfoHelp label="Coverage">
                  The missing-data policy and the minimum share of valid, unique locations that must
                  have data in every layer.
                </InfoHelp>
              </dt>
              <dd>
                {config.inputValidation?.coveragePolicy ?? 'require-all'} ·{' '}
                {config.inputValidation?.minimumCoveragePercent ?? 100}%
              </dd>
            </div>
            <div>
              <dt className="text-muted-foreground">
                Features <InfoHelp label="Features">{analysisHelp.features}</InfoHelp>
              </dt>
              <dd>{list(config.model.featureClasses)}</dd>
            </div>
            <div>
              <dt className="text-muted-foreground">
                Regularization{' '}
                <InfoHelp label="Regularization">{analysisHelp.regularization}</InfoHelp>
              </dt>
              <dd>{config.model.regularizationMultiplier}</dd>
            </div>
            <div>
              <dt className="text-muted-foreground">
                Evaluation <InfoHelp label="Evaluation">{analysisHelp.evaluation}</InfoHelp>
              </dt>
              <dd>
                {config.validation.method === 'k-fold'
                  ? `${config.validation.folds} folds`
                  : `${Math.round(config.validation.testFraction * 100)}% held out`}
              </dd>
            </div>
            <div>
              <dt className="text-muted-foreground">
                Seed <InfoHelp label="Seed">{analysisHelp.seed}</InfoHelp>
              </dt>
              <dd className="font-mono">{config.seed}</dd>
            </div>
            <div className="sm:col-span-2">
              <dt className="text-muted-foreground">
                Terrain <InfoHelp label="Terrain">{analysisHelp.terrain}</InfoHelp>
              </dt>
              <dd>
                {config.visualization.terrain
                  ? `Elevation dataset ${config.visualization.terrain.datasetId}, metres`
                  : 'Disabled'}
              </dd>
            </div>
            <div className="sm:col-span-2">
              <dt className="text-muted-foreground">
                Configuration fingerprint{' '}
                <InfoHelp label="Configuration fingerprint">
                  {analysisHelp.configurationFingerprint}
                </InfoHelp>
              </dt>
              <dd className="break-all font-mono text-xs">{configuration.fingerprint}</dd>
            </div>
          </dl>
        ) : (
          <p className="mt-4 text-sm text-muted-foreground">Loading configuration…</p>
        )}
      </Card>
    </div>
  );
};

type PreflightPanelProps = {
  analysisId: string;
  preflight?: AnalysisPreflight;
  stale: boolean;
  onRetry: () => void;
};

export const isPreflightPending = (preflight: AnalysisPreflight | undefined): boolean =>
  !preflight || ['queued', 'running'].includes(preflight.status);

const checkVariant = {
  pending: 'neutral',
  running: 'information',
  passed: 'success',
  warning: 'warning',
  blocked: 'error',
} as const satisfies Record<AnalysisCheckStatus, React.ComponentProps<typeof Badge>['variant']>;

export const PreflightPanel: React.FC<PreflightPanelProps> = ({
  analysisId,
  preflight,
  stale,
  onRetry,
}) => (
  <Card className="overflow-hidden">
    <div className="flex items-center justify-between border-b border-border px-6 py-4">
      <h2 className="text-heading-3">
        Authoritative preflight{' '}
        <InfoHelp label="Authoritative preflight">
          A check of the current files and settings before the analysis can start.
        </InfoHelp>
      </h2>
      {preflight ? (
        <Badge
          className="capitalize"
          dot
          variant={
            preflight.status === 'passed'
              ? 'success'
              : preflight.status === 'blocked' || preflight.status === 'failed'
                ? 'error'
                : 'warning'
          }
        >
          {preflight.status}
        </Badge>
      ) : null}
    </div>
    {(
      preflight?.problems ?? preflight?.blockers.map((message) => ({ message, datasetIds: [] }))
    )?.map((problem) => (
      <Alert
        className="mx-6 mt-4"
        title="Blocking issue"
        variant="destructive"
        key={problem.message}
      >
        {problem.message}{' '}
        {problem.datasetIds.length ? (
          <Link className="underline" href={`/analyses/${analysisId}/setup/data`}>
            Replace or remove the file
          </Link>
        ) : (
          <Link className="underline" href={`/analyses/${analysisId}/setup/configuration`}>
            Edit configuration
          </Link>
        )}
      </Alert>
    ))}
    {isPreflightPending(preflight) ? (
      <div className="p-6">
        <p className="mb-2 text-sm text-muted-foreground">Checking current revisions…</p>
        <Progress active value={preflight?.progress ?? 0} />
      </div>
    ) : null}
    {stale ? (
      <Alert className="m-6" title="Out of date" variant="warning">
        The displayed preflight is stale. A new check for the current revisions is being requested.
      </Alert>
    ) : null}
    {preflight?.checks.length ? (
      <ul className="divide-y divide-border">
        {preflight.checks.map((check) => (
          <li
            className="grid gap-1 px-6 py-4 sm:grid-cols-[12rem_8rem_1fr] sm:items-center"
            key={check.id}
          >
            <span className="text-sm font-semibold">{check.label}</span>
            <span>
              <Badge className="capitalize" dot variant={checkVariant[check.status]}>
                {check.status}
              </Badge>
            </span>
            <span className="text-sm text-muted-foreground">{check.message}</span>
          </li>
        ))}
      </ul>
    ) : null}
    {preflight?.preparation ? (
      <div className="border-t border-border p-6">
        <PreparationSummary preparation={preflight.preparation} />
      </div>
    ) : null}
    {preflight?.warnings.map((warning) => (
      <Alert className="mx-6 my-4" title="Warning" variant="warning" key={warning}>
        {warning}
      </Alert>
    ))}
    {preflight?.status === 'failed' ? (
      <div className="p-4">
        <Button variant="secondary" onClick={onRetry}>
          Retry preflight
        </Button>
      </div>
    ) : null}
  </Card>
);
