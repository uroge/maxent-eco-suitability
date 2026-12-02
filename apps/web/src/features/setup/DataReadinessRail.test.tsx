import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { DataReadinessRail } from './DataReadinessRail';

const ready = {
  hasOccurrence: true,
  hasPredictor: true,
  hasUnresolvedTasks: false,
  busyLabel: undefined,
  loading: false,
  onContinue: vi.fn(),
  selectedFileCount: 0,
};

describe('DataReadinessRail', () => {
  afterEach(cleanup);

  it('lets the user continue once occurrences and a predictor are in place', () => {
    const onContinue = vi.fn();
    render(<DataReadinessRail {...ready} onContinue={onContinue} />);

    fireEvent.click(screen.getByRole('button', { name: 'Continue to Validation' }));
    expect(onContinue).toHaveBeenCalled();
  });

  it('explains what is missing before the user can continue', () => {
    render(<DataReadinessRail {...ready} hasPredictor={false} />);

    const button = screen.getByRole('button', {
      name: 'Continue to Validation',
    }) as HTMLButtonElement;
    expect(button.disabled).toBe(true);
    expect(screen.getByText('Add at least one environmental predictor to continue.')).toBeDefined();
  });

  it('asks the user to resolve interrupted uploads first', () => {
    render(<DataReadinessRail {...ready} hasUnresolvedTasks />);

    expect(screen.getByText('Resume or discard the uploads above to continue.')).toBeDefined();
  });

  it('offers to upload newly selected files on continue', () => {
    render(<DataReadinessRail {...ready} selectedFileCount={2} />);

    expect(
      (
        screen.getByRole('button', {
          name: 'Upload and continue to Validation',
        }) as HTMLButtonElement
      ).disabled
    ).toBe(false);
  });
});
