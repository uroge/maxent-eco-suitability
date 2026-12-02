import type { AnalysisInputProfile } from '@ecosuitability/contracts';

type ValidationSummaryProps = {
  checks: AnalysisInputProfile['checks'];
  duplicates: number | null;
  predictorCount: number;
  records: number | null;
};

const integerFormat = new Intl.NumberFormat('en');

export const ValidationSummary: React.FC<ValidationSummaryProps> = ({
  checks,
  duplicates,
  predictorCount,
  records,
}) => {
  const passed = checks.filter((check) => check.status === 'passed').length;
  const figures = [
    { label: 'Records', value: records === null ? '—' : integerFormat.format(records) },
    { label: 'Duplicates', value: duplicates === null ? '—' : integerFormat.format(duplicates) },
    { label: 'Predictors', value: integerFormat.format(predictorCount) },
    { label: 'Checks passed', value: `${passed} / ${checks.length}` },
  ];

  return (
    <ul
      aria-label="Validation summary"
      className="grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-border bg-border sm:grid-cols-4"
    >
      {figures.map(({ label, value }) => (
        <li className="bg-surface px-5 py-4" key={label}>
          <p className="text-label uppercase text-muted-foreground">{label}</p>
          <p className="mt-1.5 font-mono text-2xl font-medium tracking-tight">{value}</p>
        </li>
      ))}
    </ul>
  );
};
