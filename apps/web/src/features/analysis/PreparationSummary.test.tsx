import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import type { DataPreparation } from '@ecosuitability/contracts';
import { PreparationSummary } from './PreparationSummary';

const preparation: DataPreparation = {
  studyArea: {
    strategy: 'predictor-intersection',
    bufferKm: null,
    geographicBounds: [5, 43, 16, 49],
    validCells: 31_452,
  },
  grid: { crs: 'EPSG:4326', width: 264, height: 132, resolution: [0.0416667, 0.0416667] },
  coarseningFactor: 1,
  actions: [],
};

describe('preparation summary', () => {
  afterEach(cleanup);

  it('says when nothing was changed', () => {
    render(<PreparationSummary preparation={preparation} />);
    expect(screen.getByText('Nothing was changed.')).toBeTruthy();
    expect(screen.getByText('264 × 132 cells')).toBeTruthy();
    expect(screen.getByText('31,452')).toBeTruthy();
  });

  it('lists each action and marks the ones that change values', () => {
    render(
      <PreparationSummary
        preparation={{
          ...preparation,
          coarseningFactor: 2,
          studyArea: { ...preparation.studyArea, strategy: 'automatic', bufferKm: 175.4 },
          actions: [
            {
              code: 'duplicate-occurrences-removed',
              datasetIds: [],
              message: '137 occurrences were removed.',
              changesValues: false,
            },
            {
              code: 'predictors-coarsened',
              datasetIds: [],
              message: 'Cells were averaged.',
              changesValues: true,
            },
          ],
        }}
      />
    );
    expect(screen.getAllByRole('listitem')).toHaveLength(2);
    expect(screen.getAllByText('Changes values')).toHaveLength(1);
    expect(screen.getByText(/175 km buffer/)).toBeTruthy();
    expect(screen.getByText(/coarsened 2 ×/)).toBeTruthy();
  });

  it('labels a planned summary as an estimate', () => {
    render(<PreparationSummary preparation={preparation} planned />);
    expect(screen.getByText('Planned automatic changes')).toBeTruthy();
    expect(screen.getByText('Nothing needs to change.')).toBeTruthy();
    expect(screen.getByText(/estimate from the metadata of the files/)).toBeTruthy();
  });
});
