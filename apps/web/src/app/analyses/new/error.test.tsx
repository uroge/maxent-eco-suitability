import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import NewAnalysisError from './error';

describe('new analysis error boundary', () => {
  afterEach(cleanup);

  it('says no draft was created and offers a retry', () => {
    const reset = vi.fn();
    render(<NewAnalysisError reset={reset} />);

    expect(
      screen.getByRole('heading', { level: 1, name: 'We couldn’t create a draft' })
    ).toBeDefined();
    expect(screen.getByText(/No analysis was queued/)).toBeDefined();
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(reset).toHaveBeenCalledOnce();
  });
});
