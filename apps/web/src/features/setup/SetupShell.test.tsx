import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { SetupShell } from './SetupShell';

vi.mock('../analysis/AnalysisName', () => ({ AnalysisName: () => null }));

afterEach(cleanup);

describe('SetupShell', () => {
  it('titles the step in the editorial face above its description', () => {
    render(
      <SetupShell
        analysisId="an_0123456789abcdef0123456789abcdef"
        current="data"
        title="Add your data"
        description="Upload files."
      >
        Content
      </SetupShell>
    );

    const heading = screen.getByRole('heading', { level: 1, name: 'Add your data' });
    expect(heading.className).toContain('font-serif');
    expect(screen.getByText('Upload files.')).toBeDefined();
  });

  it('shows the setup stepper for the current step', () => {
    render(
      <SetupShell
        analysisId="an_0123456789abcdef0123456789abcdef"
        current="configuration"
        title="Configure analysis"
        description="Configure the model."
      >
        Content
      </SetupShell>
    );

    expect(screen.getByRole('link', { name: /Configuration/ }).getAttribute('aria-current')).toBe(
      'step'
    );
    expect(screen.queryByRole('link', { name: /Review/ })).toBeNull();
  });
});
