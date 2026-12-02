import type { AnalysisStage } from '@ecosuitability/contracts';

export const runMilestones = ['Validate', 'Sample', 'Fit', 'Render'] as const;

type RunStageCopy = {
  label: string;
  milestone: number;
};

const stageCopy: Partial<Record<AnalysisStage, RunStageCopy>> = {
  queued: { label: 'Waiting for the analysis worker', milestone: 0 },
  preparing: { label: 'Preparing the workspace', milestone: 0 },
  downloading: { label: 'Fetching your inputs', milestone: 0 },
  parsing: { label: 'Reading occurrence records', milestone: 0 },
  'validating-inputs': { label: 'Validating occurrences and predictors', milestone: 0 },
  validating: { label: 'Validating occurrences and predictors', milestone: 0 },
  'sampling-background': { label: 'Sampling background points', milestone: 1 },
  training: { label: 'Fitting maxnet', milestone: 2 },
  evaluating: { label: 'Evaluating the model', milestone: 2 },
  projecting: { label: 'Rendering the suitability surface', milestone: 3 },
  'writing-artifacts': { label: 'Writing GIS outputs', milestone: 3 },
  'uploading-artifacts': { label: 'Publishing downloads', milestone: 3 },
  finalizing: { label: 'Finalizing results', milestone: 3 },
  retrying: { label: 'Recovering and retrying', milestone: 0 },
};

const fallback: RunStageCopy = { label: 'Scientific analysis in progress', milestone: 0 };

export function runStageCopy(stage: AnalysisStage | undefined): RunStageCopy {
  return (stage && stageCopy[stage]) || fallback;
}
