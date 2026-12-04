import { cleanup, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { aucBands } from '@/features/results/metric-interpretation';
import MethodologyPage from './page';

vi.mock('@clerk/nextjs', () => ({
  useAuth: () => ({ isLoaded: true, isSignedIn: false }),
  UserButton: () => null,
}));

describe('methodology page', () => {
  afterEach(cleanup);

  it('documents the AUC labels shown on results', () => {
    render(<MethodologyPage />);

    const table = screen.getByRole('table', { name: 'AUC interpretation bands' });
    const rows = within(table).getAllByRole('row').slice(1);
    expect(rows.map((row) => within(row).getAllByRole('cell')[1]?.textContent)).toEqual(
      aucBands.map((band) => band.label)
    );
  });

  it('shows a contents list for the long page', () => {
    render(<MethodologyPage />);

    expect(screen.getByRole('navigation', { name: 'On this page' })).toBeDefined();
  });
});
