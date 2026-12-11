import { cleanup, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { ImportanceBars } from './ImportanceBars';

describe('ImportanceBars', () => {
  afterEach(cleanup);

  it('lists variables from most to least important with their share', () => {
    render(
      <ImportanceBars
        variables={[
          { variable: 'bio12', importance: 0.21, percent: 21 },
          { variable: 'elevation', importance: 0.48, percent: 48 },
        ]}
      />
    );

    const rows = within(screen.getByRole('list', { name: 'Variable importance' })).getAllByRole(
      'listitem'
    );
    expect(rows[0]?.textContent).toContain('elevation');
    expect(rows[0]?.textContent).toContain('48.0%');
    expect(rows[1]?.textContent).toContain('bio12');
  });
});
