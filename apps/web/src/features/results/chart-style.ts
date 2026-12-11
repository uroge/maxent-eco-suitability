// Shared Recharts styling so every chart uses the same tokens and mono ticks.
export const chartAxisTick = {
  fill: 'var(--chart-axis)',
  fontFamily: 'var(--font-mono)',
  fontSize: 11,
};

export const chartAxisProps = {
  axisLine: false,
  tick: chartAxisTick,
  tickLine: false,
} as const;

export const chartGridProps = {
  stroke: 'var(--chart-grid)',
  vertical: false,
} as const;

export const chartTooltipStyle = {
  background: 'var(--surface)',
  border: '1px solid var(--border)',
  borderRadius: 'var(--radius-control)',
  color: 'var(--foreground)',
  fontFamily: 'var(--font-mono)',
  fontSize: 12,
};
