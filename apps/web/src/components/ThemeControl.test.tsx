import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ThemeControl } from './ThemeControl';

describe('theme control', () => {
  beforeEach(() => {
    window.localStorage.clear();
    delete document.documentElement.dataset.appearance;
    vi.stubGlobal(
      'matchMedia',
      vi.fn().mockReturnValue({
        matches: false,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
      })
    );
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it('offers light, dark and system choices with the stored one selected', () => {
    document.documentElement.dataset.appearance = 'dark';
    render(<ThemeControl />);

    expect(screen.getByRole('radiogroup', { name: 'Colour theme' })).toBeDefined();
    expect(screen.getByRole('radio', { name: 'Dark' }).getAttribute('aria-checked')).toBe('true');
    expect(screen.getByRole('radio', { name: 'Light' }).getAttribute('aria-checked')).toBe('false');
  });

  it('applies and remembers the chosen theme', async () => {
    render(<ThemeControl />);

    fireEvent.click(screen.getByRole('radio', { name: 'Dark' }));

    expect(document.documentElement.dataset.theme).toBe('dark');
    expect(document.documentElement.dataset.appearance).toBe('dark');
    expect(window.localStorage.getItem('app:appearance')).toBe('dark');
    expect((await screen.findByRole('radio', { name: 'Dark' })).getAttribute('aria-checked')).toBe(
      'true'
    );
  });

  it('resolves the system choice from the operating system preference', () => {
    render(<ThemeControl />);

    fireEvent.click(screen.getByRole('radio', { name: 'System' }));

    expect(document.documentElement.dataset.appearance).toBe('system');
    expect(document.documentElement.dataset.theme).toBe('light');
  });
});
