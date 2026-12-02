import type { MapInspection } from '@ecosuitability/contracts';
import { Badge, InfoHelp } from '@ecosuitability/ui';
import { analysisHelp } from '../analysis/analysis-help';
import { suitabilityBand } from './suitability-band';

type MapInspectorProps = { inspection: MapInspection | undefined };

export const MapInspector: React.FC<MapInspectorProps> = ({ inspection }) => {
  const predictors = Object.entries(inspection?.predictors ?? {});

  return (
    <div>
      <h2 className="text-label uppercase text-muted-foreground">Selected point</h2>
      {inspection ? (
        <dl className="mt-4 space-y-4 text-sm">
          <div>
            <dt className="text-muted-foreground">
              Coordinates{' '}
              <InfoHelp label="Coordinates">
                Longitude and latitude, in that order, in decimal degrees.
              </InfoHelp>
            </dt>
            <dd className="font-mono">
              {inspection.longitude.toFixed(5)}, {inspection.latitude.toFixed(5)}
            </dd>
          </div>
          <div>
            <dt className="text-muted-foreground">
              Suitability <InfoHelp label="Suitability">{analysisHelp.suitability}</InfoHelp>
            </dt>
            <dd className="mt-1 flex flex-wrap items-baseline justify-between gap-2">
              <span className="font-mono text-3xl font-medium tracking-tight">
                {inspection.suitability?.toFixed(4) ?? 'No data'}
              </span>
              {inspection.suitability === null || inspection.suitability === undefined ? null : (
                <Badge variant={suitabilityBand(inspection.suitability).tone}>
                  {suitabilityBand(inspection.suitability).label}
                </Badge>
              )}
            </dd>
          </div>
          <div>
            <dt className="text-muted-foreground">
              Threshold class <InfoHelp label="Threshold class">{analysisHelp.threshold}</InfoHelp>
            </dt>
            <dd>
              {inspection.thresholdClass === null
                ? 'No data'
                : inspection.thresholdClass === 1
                  ? 'Suitable'
                  : 'Below threshold'}
            </dd>
          </div>
          <div>
            <dt className="text-muted-foreground">
              Nearest occurrence{' '}
              <InfoHelp label="Nearest occurrence">
                Distance in metres to the closest observation retained for this analysis.
              </InfoHelp>
            </dt>
            <dd>
              {inspection.nearestOccurrenceMetres === null
                ? 'No occurrences'
                : `${inspection.nearestOccurrenceMetres.toFixed(0)} m`}
            </dd>
          </div>
        </dl>
      ) : (
        <p className="mt-3 text-sm text-muted-foreground">
          Select a point on the map to see its suitability score, environmental values, and distance
          to the nearest observation.
        </p>
      )}
      {predictors.length ? (
        <section className="mt-5 border-t border-border pt-3">
          <h3 className="text-sm font-medium">
            Environmental values
            <InfoHelp label="Environmental values">
              These measurements or category codes come from the environmental layers at the
              selected point. Units and category meanings depend on the original layer.
            </InfoHelp>
          </h3>
          <dl className="mt-2 space-y-3 text-sm">
            {predictors.map(([label, value]) => (
              <div key={label}>
                <dt className="text-muted-foreground">{label}</dt>
                <dd className="font-mono">
                  {typeof value === 'number' ? value.toPrecision(6) : (value ?? 'No data')}
                </dd>
              </div>
            ))}
          </dl>
        </section>
      ) : null}
    </div>
  );
};
