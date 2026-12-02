import { cleanup, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import Home from './page';

vi.mock('@clerk/nextjs', () => ({
  useAuth: () => ({ isLoaded: true, isSignedIn: false }),
  UserButton: () => null,
}));

describe('landing page', () => {
  afterEach(cleanup);

  it('leads with one headline and a single accent call to action', () => {
    const { container } = render(<Home />);

    const heading = screen.getByRole('heading', {
      level: 1,
      name: 'From field observations to habitat maps.',
    });
    expect(heading.querySelector('br')).toBeNull();
    expect(screen.getByRole('link', { name: 'Start analysis' }).getAttribute('href')).toBe(
      '/analyses/new'
    );
    expect(screen.getByRole('link', { name: 'Try the example dataset' }).getAttribute('href')).toBe(
      '/analyses/new?example=1'
    );
    expect(screen.getByRole('link', { name: 'Read the methodology' }).getAttribute('href')).toBe(
      '#methodology'
    );
    expect(container.querySelectorAll('.bg-lichen')).toHaveLength(1);
  });

  it('states the trust guarantees beside the actions', () => {
    render(<Home />);

    const trust = screen.getByRole('list', { name: 'What you can rely on' });
    expect(
      within(trust)
        .getAllByRole('listitem')
        .map((item) => item.textContent)
    ).toEqual(['Private by default', 'Results kept 48 h', 'Seeds and checksums']);
  });

  it('shows the illustrated suitability map with floating legend and example cards', () => {
    const { container } = render(<Home />);

    expect(
      screen.getByRole('img', {
        name: /scientific atlas illustration showing habitat suitability/i,
      })
    ).toBeDefined();
    expect(container.querySelector('[data-atlas-composition="map"]')).not.toBeNull();
    expect(container.querySelector('[data-atlas-element="occurrence-focus"]')).not.toBeNull();
    expect(screen.getByRole('group', { name: 'Habitat suitability legend' })).toBeDefined();
    expect(screen.getByRole('group', { name: 'Example result' })).toBeDefined();
    expect(container.querySelector('[class*="bg-linear-to"]')).toBeNull();
  });

  it('keeps the rest of the landing content', () => {
    render(<Home />);

    expect(screen.getByText('How it works')).toBeDefined();
    expect(screen.getByRole('heading', { name: 'Accepted formats' })).toBeDefined();
    expect(screen.getByRole('contentinfo')).toBeDefined();
    expect(screen.getByRole('navigation', { name: 'Primary' })).toBeDefined();
  });
});
