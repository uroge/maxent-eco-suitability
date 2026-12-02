import { readFileSync } from 'node:fs';
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { AnimatedBrandMark, BrandedLoading, Button, InlinePulse } from './index';

afterEach(cleanup);

const stylesheet = readFileSync(`${__dirname}/styles.css`, 'utf8');

function reducedMotionRules(): string {
  const start = stylesheet.indexOf('@media (prefers-reduced-motion: reduce)');

  return stylesheet.slice(start);
}

describe('brand motion tiers', () => {
  it('announces the panel trace loader politely without a solid tile', () => {
    const { container } = render(
      <BrandedLoading description="Retrieving result metadata." label="Loading analysis…" />
    );

    const status = screen.getByRole('status');
    expect(status.getAttribute('aria-live')).toBe('polite');
    expect(status.textContent).toContain('Loading analysis…');
    expect(container.querySelectorAll('.brand-trace__path').length).toBeGreaterThan(0);
    expect(container.querySelector('.bg-primary')).toBeNull();
  });

  it('shows the inline pulse inside a loading button', () => {
    render(<Button loading>Saving</Button>);

    const button = screen.getByRole('button', { name: 'Saving' });
    expect(button.querySelector('[data-slot="inline-pulse"]')).not.toBeNull();
  });

  it('keeps the inline pulse when a loading button renders a link', () => {
    render(
      <Button asChild loading>
        <a href="/downloads">Preparing download</a>
      </Button>
    );

    const link = screen.getByRole('link', { name: 'Preparing download' });
    expect(link.querySelector('[data-slot="inline-pulse"]')).not.toBeNull();
  });

  it('renders the inline pulse as decoration', () => {
    const { container } = render(<InlinePulse />);

    expect(container.querySelector('svg')?.getAttribute('aria-hidden')).toBe('true');
  });

  it('drops the occurrence point in with two ripple rings', () => {
    const { container } = render(<AnimatedBrandMark title="Loading" />);

    expect(container.querySelectorAll('.brand-mark-animated__ring')).toHaveLength(2);
    expect(container.querySelector('.brand-mark-animated__point')).not.toBeNull();
  });

  it.each([
    '.brand-mark-animated__contour',
    '.brand-mark-animated__point',
    '.brand-mark-animated__ring',
    '.brand-trace__path',
    '.brand-trace__point',
    '.brand-pulse__point',
  ])('resolves %s immediately when reduced motion is requested', (selector) => {
    expect(reducedMotionRules()).toContain(selector);
  });
});
