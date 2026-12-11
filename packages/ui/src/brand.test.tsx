import { readFileSync } from 'node:fs';
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { AnimatedBrandMark, BrandLockup, BrandMark, brandImageColors } from './index';

afterEach(cleanup);

describe('Contour Leaf brand mark', () => {
  it('is decorative unless it is given a title', () => {
    render(
      <>
        <BrandMark data-testid="decorative-mark" />
        <BrandMark title="EcoSuitability" />
      </>
    );

    expect(screen.getByTestId('decorative-mark').getAttribute('aria-hidden')).toBe('true');
    expect(screen.getByRole('img', { name: 'EcoSuitability' })).toBeDefined();
  });

  it.each([
    ['full', 4],
    ['compact', 3],
    ['favicon', 1],
  ] as const)('draws the %s variant with %i strokes and one occurrence point', (variant, paths) => {
    const { container } = render(<BrandMark variant={variant} />);

    expect(container.querySelectorAll('path')).toHaveLength(paths);
    expect(container.querySelectorAll('circle')).toHaveLength(1);
  });

  it('fills the occurrence point with the lichen accent unless told otherwise', () => {
    const { container, rerender } = render(<BrandMark />);
    expect(container.querySelector('circle')?.getAttribute('fill')).toBe('var(--lichen)');

    rerender(<BrandMark accentColor="#c7b252" />);
    expect(container.querySelector('circle')?.getAttribute('fill')).toBe('#c7b252');
  });

  it('scales its strokes with the mark rather than drawing hairlines', () => {
    const { container } = render(<BrandMark />);

    expect(container.querySelector('[vector-effect="non-scaling-stroke"]')).toBeNull();
  });

  it('animates the same geometry with an accessible name', () => {
    const { container } = render(<AnimatedBrandMark title="Loading EcoSuitability" />);

    expect(screen.getByRole('img', { name: 'Loading EcoSuitability' })).toBeDefined();
    expect(container.querySelectorAll('path')).toHaveLength(4);
  });
});

describe('BrandLockup', () => {
  it('sets the wordmark in the serif face with an optional descriptor', () => {
    render(<BrandLockup descriptor="Habitat suitability modelling" />);

    expect(screen.getByText('EcoSuitability').className).toContain('font-serif');
    expect(screen.getByText('Habitat suitability modelling').className).toContain(
      'text-muted-foreground'
    );
  });

  it('uses inverse colours on strong surfaces', () => {
    render(<BrandLockup descriptor="Inverse treatment" tone="inverse" />);

    expect(screen.getByText('Inverse treatment').className).toContain('text-inverse-muted');
  });

  it('drops the descriptor in the app-bar layout', () => {
    render(<BrandLockup descriptor="Not shown" layout="app-bar" />);

    expect(screen.queryByText('Not shown')).toBeNull();
    expect(screen.getByText('EcoSuitability')).toBeDefined();
  });

  it('stacks the mark above the wordmark in the stacked layout', () => {
    render(<BrandLockup data-testid="lockup" descriptor="Habitat modelling" layout="stacked" />);

    expect(screen.getByTestId('lockup').className).toContain('flex-col');
  });
});

describe('brand image colours', () => {
  it('match the canopy, mist and lichen stylesheet primitives', () => {
    const stylesheet = readFileSync(`${__dirname}/styles.css`, 'utf8');

    expect(stylesheet).toContain(`--palette-canopy: ${brandImageColors.tile};`);
    expect(stylesheet).toContain(`--palette-mist: ${brandImageColors.foreground};`);
    expect(stylesheet).toContain(`--palette-lichen: ${brandImageColors.accent};`);
  });
});
