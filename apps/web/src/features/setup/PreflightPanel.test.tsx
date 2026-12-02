import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { AnalysisPreflight } from '@ecosuitability/contracts';
import { PreflightPanel } from './ReviewPanels';

const analysisId = 'an_0123456789abcdef0123456789abcdef';

const preflight = (overrides: Partial<AnalysisPreflight>): AnalysisPreflight => ({
  analysisId,
  inputRevision: 1,
  configurationRevision: 1,
  inputFingerprint: `jcs-sha256-v1:${'a'.repeat(64)}`,
  configurationFingerprint: `jcs-sha256-v1:${'b'.repeat(64)}`,
  policyVersion: '2026-12-01',
  status: 'blocked',
  progress: 100,
  checks: [],
  warnings: [],
  blockers: [],
  createdAt: '2026-12-01T00:00:00.000Z',
  completedAt: '2026-12-01T00:00:01.000Z',
  ...overrides,
});

describe('preflight panel', () => {
  afterEach(cleanup);

  it('offers to replace the files behind each problem and shows every problem', () => {
    render(
      <PreflightPanel
        analysisId={analysisId}
        stale={false}
        onRetry={vi.fn()}
        preflight={preflight({
          blockers: ['a.tif: broken.', 'b.tif: two bands.', 'Too few locations.'],
          problems: [
            { message: 'a.tif: broken.', datasetIds: [`ds_${'1'.repeat(32)}`] },
            { message: 'b.tif: two bands.', datasetIds: [`ds_${'2'.repeat(32)}`] },
            { message: 'Too few locations.', datasetIds: [] },
          ],
        })}
      />
    );
    const replace = screen.getAllByRole('link', { name: 'Replace or remove the file' });
    expect(replace).toHaveLength(2);
    expect(replace[0]!.getAttribute('href')).toBe(`/analyses/${analysisId}/setup/data`);
    expect(screen.getByRole('link', { name: 'Edit configuration' })).toBeTruthy();
  });

  it('still shows blockers from preflights without problem details', () => {
    render(
      <PreflightPanel
        analysisId={analysisId}
        stale={false}
        onRetry={vi.fn()}
        preflight={preflight({ blockers: ['Old blocker.'] })}
      />
    );
    expect(screen.getByText('Old blocker.')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Edit configuration' })).toBeTruthy();
  });
});
