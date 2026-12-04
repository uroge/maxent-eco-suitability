import { renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { usePrefersReducedMotion } from './use-prefers-reduced-motion';

// jsdom has no matchMedia, so each test installs one.
const mockMatchMedia = (matches: boolean): void => {
  vi.stubGlobal(
    'matchMedia',
    (media: string) =>
      ({
        matches,
        media,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
      }) as unknown as MediaQueryList
  );
};

describe('usePrefersReducedMotion', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it.each([true, false])('reports %s from the reduced-motion media query', (matches) => {
    mockMatchMedia(matches);

    expect(renderHook(() => usePrefersReducedMotion()).result.current).toBe(matches);
  });
});
