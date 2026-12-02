import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { AnalysisConfiguration } from '@ecosuitability/contracts';
import { PredictorAdvicePanel } from './PredictorAdvicePanel';

const id = (digit: string) => `ds_${digit.repeat(32)}`;

const configuration = {
  predictors: [
    { datasetId: id('1'), variableName: 'temperature', type: 'continuous' },
    { datasetId: id('2'), variableName: 'temperature_max', type: 'continuous' },
    { datasetId: id('3'), variableName: 'flat', type: 'continuous' },
    { datasetId: id('4'), variableName: 'land', type: 'categorical' },
  ],
} as AnalysisConfiguration;

describe('predictor advice panel', () => {
  afterEach(cleanup);

  it('names the overlapping predictors and applies the suggestion in one click', () => {
    const apply = vi.fn();
    render(
      <PredictorAdvicePanel
        advice={{
          pairs: [{ datasetIds: [id('1'), id('2')], correlation: 0.934 }],
          constantDatasetIds: [id('3')],
          suggestedDatasetIds: [id('1'), id('4')],
          sampledCells: 5000,
        }}
        configuration={configuration}
        applying={false}
        onApply={apply}
      />
    );
    expect(screen.getByText(/correlation \+0\.93/)).toBeTruthy();
    expect(screen.getByText(/The same value everywhere: flat/)).toBeTruthy();
    expect(screen.getByText(/removes temperature_max, flat/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Use the suggested set' }));
    expect(apply).toHaveBeenCalledWith([id('1'), id('4')]);
  });

  it('hides the action when the suggestion removes nothing', () => {
    render(
      <PredictorAdvicePanel
        advice={{
          pairs: [],
          constantDatasetIds: [],
          suggestedDatasetIds: configuration.predictors.map((predictor) => predictor.datasetId),
          sampledCells: 10,
        }}
        configuration={configuration}
        applying={false}
        onApply={vi.fn()}
      />
    );
    expect(screen.queryByRole('button', { name: 'Use the suggested set' })).toBeNull();
  });
});
