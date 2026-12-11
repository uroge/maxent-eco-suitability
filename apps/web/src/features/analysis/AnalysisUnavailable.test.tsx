import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { AnalysisUnavailable } from './AnalysisUnavailable';

describe('AnalysisUnavailable', () => {
  afterEach(cleanup);

  it('explains the analysis is gone and offers a new one', () => {
    render(<AnalysisUnavailable />);

    expect(
      screen.getByRole('heading', { level: 1, name: 'This analysis is no longer available' })
    ).toBeDefined();
    expect(screen.getByText(/missing, have expired, or belong to another account/)).toBeDefined();
    expect(screen.getByRole('link', { name: 'Start a new analysis' }).getAttribute('href')).toBe(
      '/analyses/new'
    );
  });
});
