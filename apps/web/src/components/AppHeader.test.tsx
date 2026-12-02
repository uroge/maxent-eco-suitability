import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AppHeader } from './AppHeader';

const auth = vi.hoisted(() => ({ isSignedIn: false }));

vi.mock('@clerk/nextjs', () => ({
  useAuth: () => ({ isLoaded: true, isSignedIn: auth.isSignedIn }),
  UserButton: () => <button type="button">Account</button>,
}));

vi.mock('./ThemeControl', () => ({ ThemeControl: () => null }));

describe('app header', () => {
  afterEach(cleanup);

  it('shows the app-bar lockup without the long descriptor', () => {
    render(<AppHeader />);

    expect(screen.getByRole('link', { name: 'EcoSuitability home' })).toBeDefined();
    expect(screen.queryByText(/Species & Environmental/)).toBeNull();
  });

  it('starts a new analysis from a plus action with an accessible name', () => {
    render(<AppHeader />);

    const action = screen.getByRole('link', { name: 'New analysis' });
    expect(action.getAttribute('href')).toBe('/analyses/new');
    expect(action.querySelector('.lucide-plus')).not.toBeNull();
  });

  it('offers sign in to visitors and the account menu to signed-in users', () => {
    auth.isSignedIn = false;
    const { rerender } = render(<AppHeader />);
    expect(screen.getByRole('link', { name: 'Sign in' })).toBeDefined();

    auth.isSignedIn = true;
    rerender(<AppHeader />);
    expect(screen.getByRole('button', { name: 'Account' })).toBeDefined();
    expect(screen.queryByRole('link', { name: 'Sign in' })).toBeNull();
  });
});
