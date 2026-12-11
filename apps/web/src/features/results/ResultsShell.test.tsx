import { cleanup, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ResultsShell } from './ResultsShell';
import { expiryLabel } from './ResultsStatusChip';

const analysisId = 'an_0123456789abcdef0123456789abcdef';

vi.mock('next/navigation', () => ({ usePathname: () => `/analyses/${analysisId}/map` }));
vi.mock('../analysis/AnalysisName', () => ({ AnalysisName: () => <span>Lynx lynx</span> }));
vi.mock('./DownloadBundleButton', () => ({
  DownloadBundleButton: () => <button type="button">Download bundle</button>,
}));
vi.mock('@/components/AccountControl', () => ({ AccountControl: () => null }));
vi.mock('../analysis/useAnalysis', () => ({
  useAnalysis: () => ({
    data: {
      analysis: {
        status: 'succeeded',
        expiresAt: new Date(Date.now() + 47 * 3_600_000 - 60_000).toISOString(),
      },
    },
  }),
}));

describe('ResultsShell', () => {
  afterEach(cleanup);

  it('puts brand, name, status, sections and the bundle action in one bar', () => {
    render(<ResultsShell analysisId={analysisId}>Map content</ResultsShell>);

    const bar = screen.getByRole('banner');
    expect(within(bar).getByRole('link', { name: 'EcoSuitability home' })).toBeDefined();
    expect(within(bar).getByText('Lynx lynx')).toBeDefined();
    expect(within(bar).getByText(/Complete · expires in 47 h/)).toBeDefined();
    expect(within(bar).getByRole('button', { name: 'Download bundle' })).toBeDefined();

    const sections = within(bar).getByRole('navigation', { name: 'Result sections' });
    expect(within(sections).getByRole('link', { name: 'Map' }).getAttribute('aria-current')).toBe(
      'page'
    );
    expect(within(sections).getByRole('link', { name: 'Overview' }).getAttribute('href')).toBe(
      `/analyses/${analysisId}`
    );
    expect(screen.getByText('Map content')).toBeDefined();
  });
});

describe('expiryLabel', () => {
  it('rounds up to whole hours and reports expiry', () => {
    const now = Date.parse('2026-12-02T10:00:00Z');

    expect(expiryLabel('2026-12-04T09:30:00Z', now)).toBe('expires in 48 h');
    expect(expiryLabel('2026-12-02T10:20:00Z', now)).toBe('expires within an hour');
    expect(expiryLabel('2026-12-02T09:00:00Z', now)).toBe('expired');
    expect(expiryLabel('2026-12-12T10:00:00Z', now)).toBe('expires in 10 d');
  });
});
