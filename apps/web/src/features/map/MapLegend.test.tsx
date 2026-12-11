import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { MapLegend } from './MapLegend';
import { suitabilityBand } from './suitability-band';

const legend = [
  { label: 'Low', value: 0, color: '#efe9d6' },
  { label: 'Medium', value: 0.5, color: '#73a666' },
  { label: 'High', value: 1, color: '#0f3d3b' },
];

describe('MapLegend', () => {
  afterEach(cleanup);

  it('draws the suitability ramp with its range and the threshold position', () => {
    const { container } = render(<MapLegend legend={legend} threshold={0.41} />);

    expect(screen.getByRole('group', { name: 'Habitat suitability legend' })).toBeDefined();
    expect(screen.getByText('threshold 0.41')).toBeDefined();
    const marker = container.querySelector<HTMLElement>('[data-slot="threshold-marker"]');
    expect(marker?.style.left).toBe('41%');
  });

  it('omits the threshold marker when no threshold is known', () => {
    const { container } = render(<MapLegend legend={legend} threshold={undefined} />);

    expect(container.querySelector('[data-slot="threshold-marker"]')).toBeNull();
  });
});

describe('suitabilityBand', () => {
  it.each([
    [0.1, 'Low suitability'],
    [0.5, 'Moderate suitability'],
    [0.82, 'High suitability'],
  ])('labels %f as %s', (value, label) => {
    expect(suitabilityBand(value).label).toBe(label);
  });
});
