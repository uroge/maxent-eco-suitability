import { Card } from '@ecosuitability/ui';

type Position = readonly [number, number];

type PointSummary = {
  count: number;
  extent: [number, number, number, number];
};

export const summarizePoints = (points: readonly Position[]): PointSummary => {
  const longitudes = points.map(([longitude]) => longitude);
  const latitudes = points.map(([, latitude]) => latitude);

  return {
    count: points.length,
    extent: [
      Math.min(...longitudes),
      Math.min(...latitudes),
      Math.max(...longitudes),
      Math.max(...latitudes),
    ],
  };
};

const formatRange = (from: number, to: number, positive: string, negative: string): string => {
  const hemisphere = from >= 0 && to >= 0 ? positive : from < 0 && to < 0 ? negative : '';
  const value = (degrees: number) => (hemisphere ? Math.abs(degrees) : degrees).toFixed(2);

  return `${value(from)}–${value(to)}°${hemisphere ? ` ${hemisphere}` : ''}`;
};

const viewport = { height: 160, margin: 14, width: 280 } as const;

type LocalOccurrencePreviewProps = {
  points: readonly Position[];
};

export const LocalOccurrencePreview: React.FC<LocalOccurrencePreviewProps> = ({ points }) => {
  const { count, extent } = summarizePoints(points);
  const [west, south, east, north] = extent;
  const span = Math.max(east - west, north - south, 0.01);
  const scale = Math.min(
    (viewport.width - viewport.margin * 2) / span,
    (viewport.height - viewport.margin * 2) / span
  );
  const offsetX = (viewport.width - (east - west) * scale) / 2;
  const offsetY = (viewport.height - (north - south) * scale) / 2;

  return (
    <Card className="overflow-hidden">
      <svg
        aria-label={`${count} occurrence points from the selected file`}
        className="block h-40 w-full bg-muted"
        role="img"
        viewBox={`0 0 ${viewport.width} ${viewport.height}`}
      >
        <g className="text-border" stroke="currentColor" strokeWidth={1}>
          {[0.25, 0.5, 0.75].map((fraction) => (
            <line
              key={fraction}
              x1={0}
              x2={viewport.width}
              y1={viewport.height * fraction}
              y2={viewport.height * fraction}
            />
          ))}
        </g>
        <g className="text-foreground" fill="currentColor">
          {points.map(([longitude, latitude], index) => (
            <circle
              className="stroke-surface"
              cx={offsetX + (longitude - west) * scale}
              cy={viewport.height - (offsetY + (latitude - south) * scale)}
              key={`${longitude}-${latitude}-${index}`}
              r={3.2}
              strokeWidth={1.4}
            />
          ))}
        </g>
      </svg>
      <dl className="grid grid-cols-2 gap-3 px-4 py-3">
        <div>
          <dt className="text-xs text-muted-foreground">Points</dt>
          <dd className="font-mono text-data font-medium">{count}</dd>
        </div>
        <div>
          <dt className="text-xs text-muted-foreground">Extent</dt>
          <dd className="font-mono text-data font-medium">{formatRange(west, east, 'E', 'W')}</dd>
        </div>
      </dl>
    </Card>
  );
};
