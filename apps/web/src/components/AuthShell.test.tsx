import { cleanup, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { AuthShell } from './AuthShell';

describe('AuthShell', () => {
  afterEach(cleanup);

  it('frames the Clerk form with a branded editorial panel', () => {
    render(
      <AuthShell>
        <form aria-label="Authentication form">Clerk form</form>
      </AuthShell>
    );

    expect(screen.getByRole('main')).toBeDefined();
    expect(
      screen.getByRole('heading', {
        level: 1,
        name: 'Every habitat map starts with a field record.',
      })
    ).toBeDefined();
    expect(screen.getByRole('form', { name: 'Authentication form' })).toBeDefined();
    expect(screen.getAllByRole('link', { name: /EcoSuitability home/i })).toHaveLength(2);
  });

  it('lists three proof points under the headline', () => {
    render(
      <AuthShell>
        <form aria-label="Authentication form" />
      </AuthShell>
    );

    const proof = screen.getByRole('list', { name: 'Why EcoSuitability' });
    expect(
      within(proof)
        .getAllByRole('listitem')
        .map((item) => item.textContent)
    ).toEqual([
      'MaxEnt via R maxnet',
      'GIS-ready, checksummed outputs',
      'Private results, kept 48 h',
    ]);
  });
});
