import { describe, expect, it } from 'vitest';
import { runMilestones, runStageCopy } from './run-stage';

describe('run stage copy', () => {
  it.each([
    ['validating-inputs', 'Validating occurrences and predictors', 0],
    ['sampling-background', 'Sampling background points', 1],
    ['training', 'Fitting maxnet', 2],
    ['projecting', 'Rendering the suitability surface', 3],
    ['writing-artifacts', 'Writing GIS outputs', 3],
  ] as const)('describes %s as “%s” in milestone %i', (stage, copy, milestone) => {
    expect(runStageCopy(stage)).toEqual({ label: copy, milestone });
  });

  it('falls back to a generic line for unknown or missing stages', () => {
    expect(runStageCopy(undefined).label).toBe('Scientific analysis in progress');
    expect(runStageCopy('executing').label).toBe('Scientific analysis in progress');
  });

  it('names the four milestones shown on the splash', () => {
    expect(runMilestones).toEqual(['Validate', 'Sample', 'Fit', 'Render']);
  });
});
