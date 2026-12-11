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

  it('walks through the workflow in three numbered cards', () => {
    render(<Home />);

    const workflow = screen.getByRole('region', { name: 'Three steps from records to a map.' });
    const steps = within(within(workflow).getByRole('list')).getAllByRole('listitem');
    expect(
      steps.map((step) => within(step).getByRole('heading', { level: 3 }).textContent)
    ).toEqual(['Upload data', 'Model suitability', 'Explore results']);
  });

  it('lists the outputs as artefact tiles named by their files', () => {
    render(<Home />);

    const outputs = screen.getByRole('region', { name: 'GIS-ready outputs you can verify.' });
    for (const filename of ['suitability.tif', 'occurrences.geojson', 'response-curves.json']) {
      expect(within(outputs).getByText(filename)).toBeDefined();
    }
  });

  it('summarises the methodology and links to the full page', () => {
    render(<Home />);

    const methodology = screen.getByRole('region', { name: 'Open, reproducible methodology.' });
    expect(
      within(methodology)
        .getAllByRole('term')
        .map((term) => term.textContent)
    ).toEqual(['Algorithm', 'Threshold', 'Projection', 'Reproducibility', 'Inputs']);
    expect(
      within(methodology)
        .getByRole('link', { name: 'Read the full methodology' })
        .getAttribute('href')
    ).toBe('/methodology');
  });

  it('ends with a quiet footer carrying the mark and legal links', () => {
    render(<Home />);

    const footer = screen.getByRole('contentinfo');
    expect(within(footer).getByRole('link', { name: 'EcoSuitability home' })).toBeDefined();
    const links = within(
      within(footer).getByRole('navigation', { name: 'Footer navigation' })
    ).getAllByRole('link');
    expect(links.map((link) => link.textContent)).toEqual(['Methodology', 'Privacy', 'Terms']);
    for (const link of links) {
      expect(link.className).toContain('min-h-11');
    }
    expect(screen.getByRole('navigation', { name: 'Primary' })).toBeDefined();
  });
});
