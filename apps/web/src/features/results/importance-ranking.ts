import type { AnalysisDiagnostics } from '@ecosuitability/contracts';

export type ImportanceVariable = AnalysisDiagnostics['importance']['variables'][number];

export type ResponseCurve = AnalysisDiagnostics['responseCurves']['curves'][number];

/** Variables from most to least important. */
export const rankImportance = (variables: readonly ImportanceVariable[]): ImportanceVariable[] =>
  [...variables].sort((left, right) => right.percent - left.percent);

/** The response curve to feature: the most important continuous predictor. */
export const featuredResponseCurve = (
  variables: readonly ImportanceVariable[],
  curves: readonly ResponseCurve[]
): ResponseCurve | undefined => {
  for (const { variable } of rankImportance(variables)) {
    const curve = curves.find((item) => item.variable === variable && item.type === 'continuous');
    if (curve) {
      return curve;
    }
  }

  return curves.find((curve) => curve.type === 'continuous');
};

/** Compact, non-scientific formatting for predictor values. */
export const formatPredictorValue = (value: number): string =>
  value.toLocaleString('en', { maximumFractionDigits: Math.abs(value) >= 100 ? 0 : 3 });
