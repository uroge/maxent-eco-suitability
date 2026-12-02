import { describe, expect, it } from 'vitest';
import { aucInterpretation } from './metric-interpretation';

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
