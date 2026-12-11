import { describe, expect, it } from 'vitest';
import { aucBandRange, aucBands, aucInterpretation } from './metric-interpretation';

describe('aucInterpretation', () => {
  it.each([
    [0.95, 'Excellent discrimination', 'success'],
    [0.85, 'Good discrimination', 'success'],
    [0.75, 'Acceptable discrimination', 'warning'],
    [0.6, 'Poor discrimination', 'error'],
  ] as const)('reads %f as %s', (auc, label, tone) => {
    expect(aucInterpretation(auc)).toEqual({ label, tone });
  });
});

describe('aucBands', () => {
  it('lists every band from best to worst with its lower bound', () => {
    expect(aucBands.map(({ label, min }) => [label, min])).toEqual([
      ['Excellent discrimination', 0.9],
      ['Good discrimination', 0.8],
      ['Acceptable discrimination', 0.7],
      ['Poor discrimination', 0],
    ]);
  });
});

describe('aucBandRange', () => {
  it('describes each band as a readable AUC range', () => {
    expect(aucBands.map((_, index) => aucBandRange(index))).toEqual([
      '≥ 0.90',
      '0.80–0.90',
      '0.70–0.80',
      '< 0.70',
    ]);
  });
});
