import type { DataPreparation } from '@ecosuitability/contracts';
import { Badge, InfoHelp } from '@ecosuitability/ui';
import { analysisHelp } from './analysis-help';

// A planned summary comes from the input profile and is an estimate.
type PreparationSummaryProps = { preparation: DataPreparation; planned?: boolean };

const strategyLabels: Record<DataPreparation['studyArea']['strategy'], string> = {
  'predictor-intersection': 'Area shared by every predictor',
  automatic: 'Around the occurrences, chosen automatically',
  'occurrence-buffer': 'Around the occurrences',
};

const resolutionFormat = new Intl.NumberFormat(undefined, { maximumSignificantDigits: 4 });

export const PreparationSummary: React.FC<PreparationSummaryProps> = ({
  preparation,
  planned = false,
}) => {
  const { studyArea, grid, coarseningFactor, actions } = preparation;
  return (
    <section aria-label="Automatic preparation" className="space-y-4">
      <h3 className="font-semibold">
        {planned ? 'Planned automatic changes' : 'What was changed automatically'}{' '}
        <InfoHelp label="Automatic changes">{analysisHelp.preparation}</InfoHelp>
      </h3>
      {planned ? (
        <p className="text-sm text-muted-foreground">
          An estimate from the metadata of the files, with the default settings. Review shows the
          exact changes after preflight.
        </p>
      ) : null}
      {actions.length ? (
        <ul className="space-y-2 text-sm">
          {actions.map((action) => (
            <li
              className="flex flex-wrap items-baseline gap-2"
              key={`${action.code}:${action.message}`}
            >
              <span className="min-w-0 break-words">{action.message}</span>
              {action.changesValues ? <Badge variant="warning">Changes values</Badge> : null}
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-muted-foreground">
          {planned ? 'Nothing needs to change.' : 'Nothing was changed.'}
        </p>
      )}
      <dl className="grid gap-3 text-sm sm:grid-cols-2 lg:grid-cols-4">
        <div>
          <dt className="text-muted-foreground">Study area</dt>
          <dd>
            {studyArea.bufferKm || studyArea.strategy !== 'automatic'
              ? strategyLabels[studyArea.strategy]
              : strategyLabels['predictor-intersection']}
            {studyArea.bufferKm ? `, ${Math.round(studyArea.bufferKm)} km buffer` : ''}
          </dd>
        </div>
        <div>
          <dt className="text-muted-foreground">Prepared grid</dt>
          <dd>
            {grid.width.toLocaleString()} × {grid.height.toLocaleString()} cells
            {coarseningFactor > 1 ? `, coarsened ${coarseningFactor} ×` : ''}
          </dd>
        </div>
        <div>
          <dt className="text-muted-foreground">{planned ? 'Cells' : 'Valid cells'}</dt>
          <dd>{studyArea.validCells.toLocaleString()}</dd>
        </div>
        <div>
          <dt className="text-muted-foreground">Cell size</dt>
          <dd>{grid.resolution.map((value) => resolutionFormat.format(value)).join(' × ')}</dd>
        </div>
      </dl>
    </section>
  );
};
