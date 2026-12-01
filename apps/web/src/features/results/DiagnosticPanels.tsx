'use client';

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
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';

export const EvaluationDiagnostics: React.FC<{
  metrics: AnalysisDiagnostics['metrics'];
}> = ({ metrics }) => (
  <div className="mt-6 space-y-6">
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
      {[
        { label: 'Mean AUC', metric: metrics.auc.mean, help: analysisHelp.meanAuc },
        {
          label: 'AUC standard deviation',
          metric: metrics.auc.standardDeviation,
          help: analysisHelp.aucSpread,
        },
        {
          label: 'Minimum AUC',
          metric: metrics.auc.minimum,
          help: 'Lowest AUC across the evaluation runs.',
        },
        {
          label: 'Maximum AUC',
          metric: metrics.auc.maximum,
          help: 'Highest AUC across the evaluation runs.',
        },
      ].map(({ label, metric, help }) => (
        <Card className="p-5" key={label}>
          <p className="text-xs uppercase tracking-wide text-muted-foreground">
            {label} <InfoHelp label={label}>{help}</InfoHelp>
          </p>
          <p className="mt-2 font-mono text-2xl font-semibold">{metric.toFixed(3)}</p>
        </Card>
      ))}
    </div>
    <div className="grid gap-6 lg:grid-cols-[1.4fr_1fr]">
      <Card className="p-6">
        <h2 className="font-semibold">
          Pooled held-out ROC{' '}
          <InfoHelp label="Pooled held-out ROC">
            Combines scores for reserved observations and background points across evaluation runs.
            The curve shows how the share of each group marked suitable changes with the cutoff.
          </InfoHelp>
        </h2>
        <div className="mt-4 h-80">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={metrics.pooledRoc}>
              <CartesianGrid stroke="var(--border)" />
              <XAxis dataKey="falsePositiveRate" type="number" domain={[0, 1]} />
              <YAxis dataKey="truePositiveRate" domain={[0, 1]} />
              <Tooltip />
              <Area
                type="linear"
                dataKey="truePositiveRate"
                stroke="var(--suitability-2)"
                fill="var(--accent)"
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </Card>
      <Card className="overflow-hidden">
        <div className="p-5">
          <h2 className="font-semibold">Evaluation runs</h2>
          <p className="mt-2 text-sm text-muted-foreground">
            AUC is shown without a generic quality label; interpretation depends on sampling design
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
                <TableCell className="font-mono">{run.auc.toFixed(3)}</TableCell>
                <TableCell>{run.presenceCount}</TableCell>
                <TableCell>{run.backgroundCount}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </Card>
    </div>
    <Card className="overflow-hidden">
      <div className="p-5">
        <h2 className="font-semibold">Threshold and confusion metrics</h2>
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
              <TableCell>{metrics.threshold.threshold.toFixed(4)}</TableCell>
              <TableCell>{metrics.threshold.sensitivity.toFixed(4)}</TableCell>
              <TableCell>{metrics.threshold.specificity.toFixed(4)}</TableCell>
              <TableCell>{metrics.threshold.truePositive}</TableCell>
              <TableCell>{metrics.threshold.falseNegative}</TableCell>
              <TableCell>{metrics.threshold.trueNegative}</TableCell>
              <TableCell>{metrics.threshold.falsePositive}</TableCell>
            </TableRow>
          </TableBody>
        </Table>
      </div>
    </Card>
    <Card className="overflow-hidden">
      <div className="p-5">
        <h2 className="font-semibold">Pooled ROC data</h2>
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
                  A suitability score used to calculate the two rates in this row. The map uses the
                  selected cutoff shown in the threshold summary.
                </InfoHelp>
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {metrics.pooledRoc.map((point, index) => (
              <TableRow key={`${point.threshold}-${index}`}>
                <TableCell>{point.falsePositiveRate.toFixed(5)}</TableCell>
                <TableCell>{point.truePositiveRate.toFixed(5)}</TableCell>
                <TableCell>{point.threshold.toFixed(5)}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </Card>
  </div>
);

export const ImportanceDiagnostics: React.FC<{
  importance: AnalysisDiagnostics['importance'];
}> = ({ importance }) => (
  <Card className="mt-6 p-6">
    <h2 className="font-semibold">
      Permutation importance{' '}
      <InfoHelp label="Permutation importance">{analysisHelp.importance}</InfoHelp>
    </h2>
    <div className="mt-4 h-80">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={importance.variables}>
          <CartesianGrid stroke="var(--border)" />
          <XAxis dataKey="variable" />
          <YAxis unit="%" />
          <Tooltip />
          <Bar dataKey="percent" fill="var(--suitability-2)" />
        </BarChart>
      </ResponsiveContainer>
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
        {importance.variables.map((item) => (
          <TableRow key={item.variable}>
            <TableCell>{item.variable}</TableCell>
            <TableCell>{item.importance.toFixed(4)}</TableCell>
            <TableCell>{item.percent.toFixed(1)}%</TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  </Card>
);

export const ResponseDiagnostics: React.FC<{
  curves: AnalysisDiagnostics['responseCurves'];
}> = ({ curves }) => {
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
        <h2 className="font-semibold">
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
      <div className="mt-4 h-80">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={curveData}>
            <CartesianGrid stroke="var(--border)" />
            <XAxis dataKey="value" />
            <YAxis domain={[0, 1]} />
            <Tooltip />
            <Line dataKey="suitability" stroke="var(--suitability-2)" dot={false} />
          </LineChart>
        </ResponsiveContainer>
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
              <TableCell>{item.value}</TableCell>
              <TableCell>{item.suitability}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </Card>
  );
};
