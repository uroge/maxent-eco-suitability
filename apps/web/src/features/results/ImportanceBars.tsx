import { rankImportance, type ImportanceVariable } from './importance-ranking';

type ImportanceBarsProps = {
  variables: readonly ImportanceVariable[];
};

export const ImportanceBars: React.FC<ImportanceBarsProps> = ({ variables }) => {
  const ranked = rankImportance(variables);
  // Bars are scaled to the most important variable so the ranking reads at a glance.
  const widest = Math.max(...ranked.map(({ percent }) => percent), 1);

  return (
    <ul aria-label="Variable importance" className="flex flex-col gap-3.5">
      {ranked.map(({ percent, variable }, index) => (
        <li
          className="grid grid-cols-[minmax(0,9rem)_minmax(0,1fr)_3.5rem] items-center gap-3 text-sm"
          key={variable}
        >
          <span className="truncate font-mono text-data">{variable}</span>
          <span aria-hidden="true" className="h-2.5 overflow-hidden rounded-pill bg-muted">
            <span
              className="block h-full rounded-pill bg-chart-primary"
              style={{
                opacity: Math.max(0.45, 1 - index * 0.18),
                width: `${(percent / widest) * 100}%`,
              }}
            />
          </span>
          <span className="text-right font-mono text-data">{percent.toFixed(1)}%</span>
        </li>
      ))}
    </ul>
  );
};
