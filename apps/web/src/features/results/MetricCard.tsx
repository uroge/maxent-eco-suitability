import { Card, InfoHelp, cn } from '@ecosuitability/ui';

type MetricCardProps = {
  help?: string;
  label: string;
  note?: string;
  tone?: 'success' | 'warning' | 'error' | 'muted';
  value: string;
};

const toneClass = {
  success: 'text-success',
  warning: 'text-warning',
  error: 'text-destructive',
  muted: 'text-muted-foreground',
} as const;

export const MetricCard: React.FC<MetricCardProps> = ({
  help,
  label,
  note,
  tone = 'muted',
  value,
}) => (
  <Card className="p-5">
    <p className="text-label uppercase text-muted-foreground">
      {label} {help ? <InfoHelp label={label}>{help}</InfoHelp> : null}
    </p>
    <p className="mt-2 font-mono text-4xl font-medium tracking-tight">{value}</p>
    {note ? (
      <p
        className={cn(
          'mt-1.5 text-sm',
          tone === 'muted' ? undefined : 'font-semibold',
          toneClass[tone]
        )}
      >
        {note}
      </p>
    ) : null}
  </Card>
);
