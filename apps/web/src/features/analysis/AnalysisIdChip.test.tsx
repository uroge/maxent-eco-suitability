import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AnalysisIdChip } from './AnalysisIdChip';

describe('analysis ID chip', () => {
  afterEach(cleanup);

  it('copies the analysis ID from a labelled control', () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.assign(navigator, { clipboard: { writeText } });
    render(<AnalysisIdChip analysisId="an_0123" />);

    fireEvent.click(screen.getByRole('button', { name: 'Copy analysis ID an_0123' }));

    expect(writeText).toHaveBeenCalledWith('an_0123');
  });
});
