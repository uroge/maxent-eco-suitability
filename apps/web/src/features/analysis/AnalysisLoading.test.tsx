import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { AnalysisLoading } from './AnalysisLoading';

describe('AnalysisLoading', () => {
  afterEach(cleanup);

  it('announces the analysis is loading', () => {
    render(<AnalysisLoading />);

    expect(screen.getByRole('status').textContent).toContain('Loading analysis…');
  });
});
