import { cleanup, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { UploadPreparationSummary } from './UploadPreparationSummary';

const file = (name: string, size: number) => new File([new Uint8Array(size)], name);

afterEach(cleanup);

describe('UploadPreparationSummary', () => {
  it('shows nothing before predictors are chosen', () => {
    const { container } = render(
      <UploadPreparationSummary preparation={{ status: 'idle', predictors: [] }} />
    );
    expect(container.innerHTML).toBe('');
  });

  it('announces that the predictors are being prepared', () => {
    render(<UploadPreparationSummary preparation={{ status: 'preparing', predictors: [] }} />);
    expect(screen.getByRole('status').textContent).toBe('Preparing the predictors…');
  });

  it('shows upload and original sizes in total and per file', () => {
    const original = file('bio1.tif', 9_000_000);
    render(
      <UploadPreparationSummary
        preparation={{
          status: 'ready',
          predictors: [
            {
              original,
              file: file('bio1.tif', 700_000),
              dimensions: { width: 8640, height: 3600 },
            },
            {
              original: file('bio2.zip', 300_000),
              file: file('bio2.zip', 300_000),
              reason: 'archive',
            },
          ],
        }}
      />
    );

    expect(screen.getByRole('status').textContent).toBe(
      '1 MB of 9.3 MB, only the area around the occurrences.'
    );
    const items = within(screen.getByRole('list')).getAllByRole('listitem');
    expect(items[0]!.textContent).toContain('8,640 × 3,600 cells');
    expect(items[0]!.textContent).toContain('0.7 MB of 9 MB.');
    expect(items[1]!.textContent).toContain(
      'Whole file, 0.3 MB, because ZIP archives are uploaded as they are.'
    );
    expect(screen.queryByText(/early hints/)).toBeNull();
  });

  it('flags files the scientific checks will probably reject, without blocking them', () => {
    const unreadable = file('notes.tif', 10);
    const elsewhere = file('africa.tif', 10);
    render(
      <UploadPreparationSummary
        preparation={{
          status: 'ready',
          predictors: [
            { original: unreadable, file: unreadable, reason: 'not-tiff' },
            { original: elsewhere, file: elsewhere, reason: 'no-overlap' },
          ],
        }}
      />
    );

    expect(screen.getByText('0 MB, the whole files.')).toBeTruthy();
    expect(screen.getByText(/does not seem to cover the occurrences/)).toBeTruthy();
    expect(screen.getByText(/Check notes.tif, africa.tif before uploading/)).toBeTruthy();
  });
});
