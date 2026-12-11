'use client';

import { usePrefersReducedMotion } from '@/lib/use-prefers-reduced-motion';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ReferenceDot,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { chartAxisProps, chartGridProps, chartTooltipStyle } from './chart-style';
import { formatPredictorValue, type ResponseCurve } from './importance-ranking';
import { ResultChart } from './ResultChart';

type ResponseCurveChartProps = {
  curve: ResponseCurve;
};

/** Where the modelled suitability peaks along a predictor. */
export const responsePeak = (curve: ResponseCurve): { value: number; suitability: number } => {
  let best = 0;
  curve.suitability.forEach((score, index) => {
    if (score > (curve.suitability[best] ?? -1)) {
      best = index;
    }
  });

  return { suitability: curve.suitability[best] ?? 0, value: curve.values[best] ?? 0 };
};

export const ResponseCurveChart: React.FC<ResponseCurveChartProps> = ({ curve }) => {
  const reducedMotion = usePrefersReducedMotion();
  const data = curve.values.map((value, index) => ({
    suitability: curve.suitability[index],
    value,
  }));
  const peak = responsePeak(curve);
  const peakLabel =
    curve.type === 'categorical' ? `category ${peak.value}` : formatPredictorValue(peak.value);
  const summary = `Response curve for ${curve.variable}: suitability peaks at ${peakLabel} with a score of ${peak.suitability.toFixed(2)}.`;

  return (
    <figure className="m-0">
      <div aria-label={summary} className="h-56" role="img">
        <ResultChart>
          {curve.type === 'categorical' ? (
            <BarChart data={data} margin={{ bottom: 0, left: -12, right: 8, top: 8 }}>
              <CartesianGrid {...chartGridProps} />
              <XAxis {...chartAxisProps} dataKey="value" type="category" />
              <YAxis {...chartAxisProps} domain={[0, 1]} />
              <Tooltip
                contentStyle={chartTooltipStyle}
                formatter={(score) => [Number(score).toFixed(3), 'Suitability']}
                labelFormatter={(value) => `Category ${String(value)}`}
              />
              <Bar
                dataKey="suitability"
                fill="var(--chart-primary)"
                isAnimationActive={!reducedMotion}
                radius={[4, 4, 0, 0]}
              />
            </BarChart>
          ) : (
            <AreaChart data={data} margin={{ bottom: 0, left: -12, right: 8, top: 8 }}>
              <CartesianGrid {...chartGridProps} />
              <XAxis
                {...chartAxisProps}
                dataKey="value"
                domain={['dataMin', 'dataMax']}
                tickFormatter={formatPredictorValue}
                type="number"
              />
              <YAxis {...chartAxisProps} domain={[0, 1]} />
              <Tooltip
                contentStyle={chartTooltipStyle}
                formatter={(score) => [Number(score).toFixed(3), 'Suitability']}
                labelFormatter={(value) => formatPredictorValue(Number(value))}
              />
              <Area
                dataKey="suitability"
                fill="var(--chart-primary)"
                fillOpacity={0.12}
                isAnimationActive={!reducedMotion}
                stroke="var(--chart-primary)"
                strokeWidth={2.4}
                type="monotone"
              />
              <ReferenceDot
                fill="var(--chart-secondary)"
                r={5}
                stroke="var(--surface)"
                strokeWidth={2}
                x={peak.value}
                y={peak.suitability}
              />
            </AreaChart>
          )}
        </ResultChart>
      </div>
      <figcaption aria-hidden="true" className="mt-2 text-sm text-muted-foreground">
        Suitability for <span className="font-mono text-data">{curve.variable}</span> peaks at{' '}
        <span className="font-mono text-data">{peakLabel}</span> with a score of{' '}
        <span className="font-mono text-data">{peak.suitability.toFixed(2)}</span>.
      </figcaption>
    </figure>
  );
};
