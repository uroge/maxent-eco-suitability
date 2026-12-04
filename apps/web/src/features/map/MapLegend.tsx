import type { MapCapabilities } from '@ecosuitability/contracts';
import { Card, cn } from '@ecosuitability/ui';

type LegendEntry = MapCapabilities['layers'][number]['legend'][number];

type MapLegendProps = {
  className?: string;
  legend: readonly LegendEntry[];
  threshold: number | undefined;
};

export const MapLegend: React.FC<MapLegendProps> = ({ className, legend, threshold }) => {
  const gradient = `linear-gradient(90deg, ${legend
    .map((entry) => `${entry.color} ${entry.value * 100}%`)
    .join(', ')})`;

  return (
    <Card
      aria-label="Habitat suitability legend"
      className={cn('flex w-72 flex-col gap-2 px-4 py-3 text-foreground', className)}
      role="group"
      variant="floating"
    >
      <span className="text-sm font-semibold">Habitat suitability</span>
      <div className="relative h-2.5 rounded-pill" style={{ background: gradient }}>
        {threshold === undefined ? null : (
          <span
            aria-hidden="true"
            className="absolute -bottom-1 -top-1 w-0.5 -translate-x-1/2 rounded-pill bg-ember"
            data-slot="threshold-marker"
            style={{ left: `${Math.round(threshold * 100)}%` }}
          />
        )}
      </div>
      <div className="flex justify-between font-mono text-xs text-muted-foreground">
        <span>{legend[0]?.value.toFixed(1)}</span>
        {threshold === undefined ? null : (
          <span className="text-ember">threshold {threshold.toFixed(2)}</span>
        )}
        <span>{legend.at(-1)?.value.toFixed(1)}</span>
      </div>
    </Card>
  );
};
