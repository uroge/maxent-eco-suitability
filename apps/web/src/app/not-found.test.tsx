import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import NotFound from './not-found';

vi.mock('@clerk/nextjs', () => ({
  useAuth: () => ({ isLoaded: true, isSignedIn: false }),
  UserButton: () => null,
}));

describe('not-found page', () => {
  afterEach(cleanup);

  it('says the page was not found and offers a way home', () => {
    render(<NotFound />);

    expect(
      screen.getByRole('heading', { level: 1, name: 'We couldn’t find that page' })
    ).toBeDefined();
    expect(screen.getByRole('link', { name: 'Back to home' }).getAttribute('href')).toBe('/');
    expect(screen.getByRole('link', { name: 'Start a new analysis' }).getAttribute('href')).toBe(
      '/analyses/new'
    );
  });
});
