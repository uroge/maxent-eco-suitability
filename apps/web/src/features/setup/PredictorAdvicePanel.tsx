import type { AnalysisConfiguration, AnalysisPreflight } from '@ecosuitability/contracts';
import { Alert, Button, Card } from '@ecosuitability/ui';

type PredictorAdvicePanelProps = {
  advice: NonNullable<AnalysisPreflight['predictorAdvice']>;
  configuration: AnalysisConfiguration;
  applying: boolean;
  error?: string;
  onApply: (datasetIds: string[]) => void;
};

const correlationFormat = new Intl.NumberFormat(undefined, {
  maximumFractionDigits: 2,
  minimumFractionDigits: 2,
  signDisplay: 'always',
});

export const PredictorAdvicePanel: React.FC<PredictorAdvicePanelProps> = ({
  advice,
  configuration,
  applying,
  error,
  onApply,
}) => {
  const names = new Map(
    configuration.predictors.map((predictor) => [predictor.datasetId, predictor.variableName])
  );
  const name = (datasetId: string) => names.get(datasetId) ?? datasetId;
  const removed = configuration.predictors.filter(
    (predictor) => !advice.suggestedDatasetIds.includes(predictor.datasetId)
  );

  return (
    <Card className="mt-6 space-y-4 p-6">
      <div>
        <h2 className="font-semibold">Overlapping predictors</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Strongly correlated predictors carry the same information, which makes response curves and
          importance harder to interpret. You can continue without changing them.
        </p>
      </div>
      {advice.pairs.length ? (
        <ul className="space-y-1 text-sm">
          {advice.pairs.map(({ datasetIds: [left, right], correlation }) => (
            <li key={`${left}:${right}`}>
              <span className="font-mono">{name(left)}</span> and{' '}
              <span className="font-mono">{name(right)}</span>: correlation{' '}
              {correlationFormat.format(correlation)}
            </li>
          ))}
        </ul>
      ) : null}
      {advice.constantDatasetIds.length ? (
        <p className="text-sm">
          The same value everywhere:{' '}
          {advice.constantDatasetIds.map((datasetId) => name(datasetId)).join(', ')}
        </p>
      ) : null}
      <p className="text-xs text-muted-foreground">
        Measured on {advice.sampledCells.toLocaleString()} cells of the prepared data.
      </p>
      {removed.length ? (
        <div className="flex flex-wrap items-center gap-3">
          <Button
            variant="secondary"
            loading={applying}
            onClick={() => onApply(advice.suggestedDatasetIds)}
          >
            Use the suggested set
          </Button>
          <span className="text-sm text-muted-foreground">
            Keeps {advice.suggestedDatasetIds.map((datasetId) => name(datasetId)).join(', ')} and
            removes {removed.map((predictor) => predictor.variableName).join(', ')}.
          </span>
        </div>
      ) : null}
      {error ? <Alert variant="destructive">{error}</Alert> : null}
    </Card>
  );
};
