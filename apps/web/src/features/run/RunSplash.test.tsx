import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { RunSplash } from './RunSplash';

afterEach(cleanup);

const base = {
  attempt: 1,
  elapsedSeconds: 75,
  failureGuidance: 'configuration' as const,
  failureMessage: undefined,
  progressMessage: undefined,
  onCancel: vi.fn(),
  cancelling: false,
  cancelError: undefined,
};

describe('run splash', () => {
  it('shows the live stage, progress and elapsed time while running', () => {
    render(<RunSplash {...base} percent={42} stage="training" status="running" />);

    expect(screen.getByRole('heading', { name: 'Fitting maxnet' })).toBeDefined();
    expect(
      screen.getByRole('progressbar', { name: 'Analysis progress' }).getAttribute('aria-valuenow')
    ).toBe('42');
    expect(screen.getByText('1:15')).toBeDefined();
    expect(screen.getByRole('button', { name: 'Cancel analysis' })).toBeDefined();
    expect(screen.getByText('Fit').getAttribute('aria-current')).toBe('step');
  });

  it('keeps the frame for a failure and offers next steps', () => {
    render(
      <RunSplash
        {...base}
        failureMessage="Predictor rasters do not overlap the occurrences."
        percent={60}
        stage="failed"
        status="failed"
      />
    );

    expect(screen.getByRole('heading', { name: 'The analysis could not finish' })).toBeDefined();
    expect(screen.getByText(/Predictor rasters do not overlap the occurrences./)).toBeDefined();
    expect(screen.getByRole('link', { name: 'Start a new analysis' })).toBeDefined();
    expect(screen.queryByRole('button', { name: 'Cancel analysis' })).toBeNull();
  });

  it('shows the server progress detail under the stage headline', () => {
    render(
      <RunSplash
        {...base}
        percent={55}
        progressMessage="Fold 3 of 5"
        stage="training"
        status="running"
      />
    );

    expect(screen.getByText('Fold 3 of 5')).toBeDefined();
  });

  it('does not offer cancellation before the analysis state has loaded', () => {
    render(<RunSplash {...base} percent={0} stage={undefined} status={undefined} />);

    expect(screen.getByRole('heading', { name: 'Loading analysis state' })).toBeDefined();
    expect(screen.queryByRole('button', { name: 'Cancel analysis' })).toBeNull();
    expect(screen.queryByRole('progressbar')).toBeNull();
  });

  it('explains a cancelled run calmly', () => {
    render(<RunSplash {...base} percent={30} stage="cancelled" status="cancelled" />);

    expect(screen.getByRole('heading', { name: 'Analysis cancelled' })).toBeDefined();
    expect(screen.getByRole('link', { name: 'Start a new analysis' })).toBeDefined();
  });
});
