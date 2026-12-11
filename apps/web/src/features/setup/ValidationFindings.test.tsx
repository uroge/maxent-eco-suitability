import { cleanup, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { ValidationFindings } from './ValidationFindings';
import { ValidationSummary } from './ValidationSummary';

describe('ValidationSummary', () => {
  afterEach(cleanup);

  it('shows records, duplicates, predictors and passed checks as figures', () => {
    render(
      <ValidationSummary
        checks={[
          { id: 'crs.match', label: 'CRS', message: 'Matches', status: 'passed' },
          { id: 'extent.overlap', label: 'Overlap', message: 'Partial', status: 'warning' },
        ]}
        duplicates={3}
        predictorCount={2}
        records={1204}
      />
    );

    const summary = screen.getByRole('list', { name: 'Validation summary' });
    expect(within(summary).getByText('1,204')).toBeDefined();
    expect(within(summary).getByText('3')).toBeDefined();
    expect(within(summary).getByText('2')).toBeDefined();
    expect(within(summary).getByText('1 / 2')).toBeDefined();
  });
});

describe('ValidationFindings', () => {
  afterEach(cleanup);

  it('lists blockers before warnings and folds passed checks away', () => {
    render(
      <ValidationFindings
        checks={[
          { id: 'crs.match', label: 'CRS', message: 'Matches', status: 'passed' },
          { id: 'extent.overlap', label: 'Overlap', message: 'Partial overlap', status: 'warning' },
          { id: 'columns.lon', label: 'Longitude', message: 'Choose a column', status: 'blocked' },
        ]}
        status="blocked"
      />
    );

    const issues = screen.getByRole('list', { name: 'Checks that need attention' });
    const items = within(issues).getAllByRole('listitem');
    expect(items[0]?.textContent).toContain('Longitude');
    expect(items[1]?.textContent).toContain('Overlap');
    expect(screen.getByText('1 check passed')).toBeDefined();
  });

  it('celebrates a clean run', () => {
    render(
      <ValidationFindings
        checks={[{ id: 'crs.match', label: 'CRS', message: 'Matches', status: 'passed' }]}
        status="passed"
      />
    );

    expect(screen.getByText('All checks passed')).toBeDefined();
    expect(screen.getByText('CRS')).toBeDefined();
  });
});
