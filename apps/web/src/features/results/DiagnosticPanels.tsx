'use client';

import { usePrefersReducedMotion } from '@/lib/use-prefers-reduced-motion';
import { useState } from 'react';
import type { AnalysisDiagnostics } from '@ecosuitability/contracts';
import {
  InfoHelp,
  Card,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@ecosuitability/ui';
import { analysisHelp } from '../analysis/analysis-help';
import { Area, AreaChart, CartesianGrid, ReferenceLine, Tooltip, XAxis, YAxis } from 'recharts';
import { chartAxisProps, chartGridProps, chartTooltipStyle } from './chart-style';
import { ImportanceBars } from './ImportanceBars';
import { rankImportance } from './importance-ranking';
import { MetricCard } from './MetricCard';
import { aucInterpretation } from './metric-interpretation';
import { ResponseCurveChart } from './ResponseCurveChart';
import { ResultChart } from './ResultChart';

type EvaluationDiagnosticsProps = {
  metrics: AnalysisDiagnostics['metrics'];
};

export const EvaluationDiagnostics: React.FC<EvaluationDiagnosticsProps> = ({ metrics }) => {
  const reducedMotion = usePrefersReducedMotion();
  const auc = aucInterpretation(metrics.auc.mean);
  const rocSummary = `Pooled ROC curve with a mean AUC of ${metrics.auc.mean.toFixed(3)} across ${metrics.evaluationRuns.length} evaluation runs.`;

  return (
    <div className="mt-6 space-y-6">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <MetricCard
          help={analysisHelp.meanAuc}
          label="Mean AUC"
          note={auc.label}
          tone={auc.tone}
          value={metrics.auc.mean.toFixed(3)}
        />
        <MetricCard
          help={analysisHelp.aucSpread}
          label="AUC standard deviation"
          value={metrics.auc.standardDeviation.toFixed(3)}
        />
        <MetricCard
          help="Lowest AUC across the evaluation runs."
          label="Minimum AUC"
          value={metrics.auc.minimum.toFixed(3)}
        />
        <MetricCard
          help="Highest AUC across the evaluation runs."
          label="Maximum AUC"
          value={metrics.auc.maximum.toFixed(3)}
        />
      </div>
      <div className="grid gap-6 lg:grid-cols-[1.4fr_1fr]">
        <Card className="p-6">
          <h2 className="text-heading-3">
            Pooled held-out ROC{' '}
            <InfoHelp label="Pooled held-out ROC">
              Combines scores for reserved observations and background points across evaluation
              runs. The curve shows how the share of each group marked suitable changes with the
              cutoff.
            </InfoHelp>
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            The further the curve bows above the diagonal, the better the model separates observed
            locations from background points.
          </p>
          <div aria-label={rocSummary} className="mt-4 h-80" role="img">
            <ResultChart>
              <AreaChart
                data={metrics.pooledRoc}
                margin={{ bottom: 0, left: -12, right: 8, top: 8 }}
              >
                <CartesianGrid {...chartGridProps} />
                <XAxis
                  {...chartAxisProps}
                  dataKey="falsePositiveRate"
                  domain={[0, 1]}
                  type="number"
                />
                <YAxis {...chartAxisProps} dataKey="truePositiveRate" domain={[0, 1]} />
                <Tooltip contentStyle={chartTooltipStyle} />
                <ReferenceLine
                  segment={[
                    { x: 0, y: 0 },
                    { x: 1, y: 1 },
                  ]}
                  stroke="var(--chart-axis)"
                  strokeDasharray="4 4"
                />
                <Area
                  dataKey="truePositiveRate"
                  fill="var(--chart-primary)"
                  fillOpacity={0.12}
                  isAnimationActive={!reducedMotion}
                  stroke="var(--chart-primary)"
                  strokeWidth={2.4}
                  type="linear"
                />
              </AreaChart>
            </ResultChart>
          </div>
        </Card>
        <Card className="overflow-hidden">
          <div className="px-6 py-5">
            <h2 className="text-heading-3">Evaluation runs</h2>
            <p className="mt-2 text-sm text-muted-foreground">
              Quality labels follow conventional AUC bands; read them alongside your sampling design
              and study context.
            </p>
          </div>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Run</TableHead>
                <TableHead>
                  AUC <InfoHelp label="AUC">{analysisHelp.auc}</InfoHelp>
                </TableHead>
                <TableHead>
                  Presence{' '}
                  <InfoHelp label="Presence">
                    Number of observed locations used to test this run.
                  </InfoHelp>
                </TableHead>
                <TableHead>
                  Background{' '}
                  <InfoHelp label="Background">
                    Number of sampled comparison locations scored in this run. These locations also
                    help train the model.
                  </InfoHelp>
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {metrics.evaluationRuns.map((run) => (
                <TableRow key={run.run}>
                  <TableCell>{run.run}</TableCell>
                  <TableCell numeric>{run.auc.toFixed(3)}</TableCell>
                  <TableCell numeric>{run.presenceCount}</TableCell>
                  <TableCell numeric>{run.backgroundCount}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Card>
      </div>
      <Card className="overflow-hidden">
        <div className="px-6 py-5">
          <h2 className="text-heading-3">Threshold and confusion metrics</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            How the published cutoff splits the tested observations and background points.
          </p>
        </div>
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>
                  Threshold <InfoHelp label="Threshold">{analysisHelp.threshold}</InfoHelp>
                </TableHead>
                <TableHead>
                  Sensitivity{' '}
                  <InfoHelp label="Sensitivity">
                    Share of tested observations scored at or above the cutoff.
                  </InfoHelp>
                </TableHead>
                <TableHead>
                  Specificity{' '}
                  <InfoHelp label="Specificity">
                    Share of tested background points scored below the cutoff.
                  </InfoHelp>
                </TableHead>
                <TableHead>
                  True positive{' '}
                  <InfoHelp label="True positive">
                    Tested observations at or above the cutoff.
                  </InfoHelp>
                </TableHead>
                <TableHead>
                  False negative{' '}
                  <InfoHelp label="False negative">Tested observations below the cutoff.</InfoHelp>
                </TableHead>
                <TableHead>
                  True negative{' '}
                  <InfoHelp label="True negative">
                    Tested background points below the cutoff.
                  </InfoHelp>
                </TableHead>
                <TableHead>
                  False positive{' '}
                  <InfoHelp label="False positive">
                    Tested background points at or above the cutoff.
                  </InfoHelp>
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              <TableRow>
                <TableCell numeric>{metrics.threshold.threshold.toFixed(4)}</TableCell>
                <TableCell numeric>{metrics.threshold.sensitivity.toFixed(4)}</TableCell>
                <TableCell numeric>{metrics.threshold.specificity.toFixed(4)}</TableCell>
                <TableCell numeric>{metrics.threshold.truePositive}</TableCell>
                <TableCell numeric>{metrics.threshold.falseNegative}</TableCell>
                <TableCell numeric>{metrics.threshold.trueNegative}</TableCell>
                <TableCell numeric>{metrics.threshold.falsePositive}</TableCell>
              </TableRow>
            </TableBody>
          </Table>
        </div>
      </Card>
      <Card className="overflow-hidden">
        <div className="px-6 py-5">
          <h2 className="text-heading-3">Pooled ROC data</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Points that define the pooled ROC curve.
          </p>
        </div>
        <div className="max-h-96 overflow-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>
                  False-positive rate{' '}
                  <InfoHelp label="False-positive rate">
                    Share of tested background points scoring at or above each cutoff.
                  </InfoHelp>
                </TableHead>
                <TableHead>
                  True-positive rate{' '}
                  <InfoHelp label="True-positive rate">
                    Share of tested observations scoring at or above each cutoff.
                  </InfoHelp>
                </TableHead>
                <TableHead>
                  Trial cutoff
                  <InfoHelp label="Trial cutoff">
                    A suitability score used to calculate the two rates in this row. The map uses
                    the selected cutoff shown in the threshold summary.
                  </InfoHelp>
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {metrics.pooledRoc.map((point, index) => (
                <TableRow key={`${point.threshold}-${index}`}>
                  <TableCell numeric>{point.falsePositiveRate.toFixed(5)}</TableCell>
                  <TableCell numeric>{point.truePositiveRate.toFixed(5)}</TableCell>
                  <TableCell numeric>{point.threshold.toFixed(5)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      </Card>
    </div>
  );
};

type ImportanceDiagnosticsProps = {
  importance: AnalysisDiagnostics['importance'];
};

export const ImportanceDiagnostics: React.FC<ImportanceDiagnosticsProps> = ({ importance }) => (
  <Card className="mt-6 p-6">
    <h2 className="text-heading-3">
      Permutation importance{' '}
      <InfoHelp label="Permutation importance">{analysisHelp.importance}</InfoHelp>
    </h2>
    <p className="mt-1 text-sm text-muted-foreground">
      How much the model&apos;s AUC drops when each predictor is shuffled, as a share of the total.
    </p>
    <div className="mt-5">
      <ImportanceBars variables={importance.variables} />
    </div>
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>Variable</TableHead>
          <TableHead>Importance</TableHead>
          <TableHead>
            Percent <InfoHelp label="Importance percent">{analysisHelp.importancePercent}</InfoHelp>
          </TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {rankImportance(importance.variables).map((item) => (
          <TableRow key={item.variable}>
            <TableCell>{item.variable}</TableCell>
            <TableCell numeric>{item.importance.toFixed(4)}</TableCell>
            <TableCell numeric>{item.percent.toFixed(1)}%</TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  </Card>
);

type ResponseDiagnosticsProps = {
  curves: AnalysisDiagnostics['responseCurves'];
};

export const ResponseDiagnostics: React.FC<ResponseDiagnosticsProps> = ({ curves }) => {
  const [selectedCurve, setSelectedCurve] = useState<string>();
  const activeCurve =
    curves.curves.find((curve) => curve.variable === selectedCurve) ?? curves.curves[0];
  if (!activeCurve) {
    return null;
  }
  const curveData = activeCurve.values.map((item, index) => ({
    value: item,
    suitability: activeCurve.suitability[index],
  }));
  return (
    <Card className="mt-6 p-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <h2 className="text-heading-3">
          Response curve · {activeCurve.variable}{' '}
          <InfoHelp label="Response curve">{analysisHelp.response}</InfoHelp>
        </h2>
        <Select value={activeCurve.variable} onValueChange={setSelectedCurve}>
          <SelectTrigger
            className="w-full sm:w-64"
            aria-label="Response curve predictor"
            aria-describedby="response-curve-choice"
          >
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {curves.curves.map((curve) => (
              <SelectItem key={curve.variable} value={curve.variable}>
                {curve.variable}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <p className="mt-2 text-sm text-muted-foreground" id="response-curve-choice">
        Choose an environmental variable to see how the model score changes across its values.
      </p>
      <div className="mt-4">
        <ResponseCurveChart curve={activeCurve} />
      </div>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>
              Predictor value{' '}
              <InfoHelp label="Predictor value">
                The measurement or category code used along this response curve.
              </InfoHelp>
            </TableHead>
            <TableHead>
              Suitability <InfoHelp label="Suitability">{analysisHelp.suitability}</InfoHelp>
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {curveData.map((item, index) => (
            <TableRow key={`${item.value}-${index}`}>
              <TableCell numeric>{item.value}</TableCell>
              <TableCell numeric>{item.suitability}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </Card>
  );
};
