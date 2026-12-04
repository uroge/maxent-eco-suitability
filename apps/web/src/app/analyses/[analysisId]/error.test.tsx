import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import AnalysisErrorPage from './error';

vi.mock('@clerk/nextjs', () => ({
  useAuth: () => ({ isLoaded: true, isSignedIn: false }),
  UserButton: () => null,
}));

describe('analysis error boundary', () => {
  afterEach(cleanup);

  it('explains the service failure and offers a retry', () => {
    const reset = vi.fn();
    render(<AnalysisErrorPage reset={reset} />);

    expect(
      screen.getByRole('heading', { level: 1, name: 'We couldn’t load this analysis' })
    ).toBeDefined();
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(reset).toHaveBeenCalledOnce();
    expect(screen.getByRole('link', { name: 'Start a new analysis' })).toBeDefined();
  });
});
