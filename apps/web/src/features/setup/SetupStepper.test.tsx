import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { SetupStepper, setupStepStates } from './SetupStepper';

const analysisId = 'an_0123456789abcdef0123456789abcdef';

describe('setup step states', () => {
  it('marks earlier steps done, the current one current and later ones locked', () => {
    expect(setupStepStates('configuration').map(({ state }) => state)).toEqual([
      'done',
      'done',
      'current',
      'locked',
    ]);
  });
});

describe('SetupStepper', () => {
  afterEach(cleanup);

  it('links completed steps, marks the current step and explains locked ones', () => {
    render(<SetupStepper analysisId={analysisId} current="validation" />);

    const nav = screen.getByRole('navigation', { name: 'Analysis setup' });
    const data = within(nav).getByRole('link', { name: /Data.*completed/ });
    expect(data.getAttribute('href')).toBe(`/analyses/${analysisId}/setup/data`);

    const current = within(nav).getByRole('link', { name: /Validation/ });
    expect(current.getAttribute('aria-current')).toBe('step');

    expect(within(nav).queryByRole('link', { name: /Configuration/ })).toBeNull();
    const locked = within(nav).getByText('Configuration').closest('[aria-disabled="true"]');
    expect(locked?.getAttribute('title')).toBe('Complete the previous steps first');
  });

  it('fills the connector up to the current step', () => {
    const { container } = render(<SetupStepper analysisId={analysisId} current="review" />);

    expect(container.querySelectorAll('[data-connector="filled"]')).toHaveLength(3);
  });

  it('summarises progress on phones and opens the same steps in a sheet', () => {
    render(<SetupStepper analysisId={analysisId} current="configuration" />);

    fireEvent.click(screen.getByRole('button', { name: 'Step 3 of 4 · Configuration' }));

    const sheet = screen.getByRole('navigation', { name: 'Mobile analysis setup' });
    expect(
      within(sheet)
        .getByRole('link', { name: /Configuration/ })
        .getAttribute('aria-current')
    ).toBe('step');
    expect(within(sheet).queryByRole('link', { name: /Review/ })).toBeNull();

    fireEvent.click(within(sheet).getByRole('link', { name: /Data/ }));
    expect(screen.queryByRole('navigation', { name: 'Mobile analysis setup' })).toBeNull();
  });

  it('announces why a locked step cannot be opened', () => {
    render(<SetupStepper analysisId={analysisId} current="data" />);

    const nav = screen.getByRole('navigation', { name: 'Analysis setup' });
    expect(within(nav).getAllByText('(Complete the previous steps first)')).toHaveLength(3);
  });
});
