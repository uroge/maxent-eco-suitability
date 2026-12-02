import { describe, expect, it } from 'vitest';
import { responsePeak } from './ResponseCurveChart';

describe('responsePeak', () => {
  it('finds the predictor value with the highest suitability', () => {
    expect(
      responsePeak({
        variable: 'elevation',
        type: 'continuous',
        values: [0, 500, 1150, 2000],
        suitability: [0.1, 0.6, 0.9, 0.3],
      })
    ).toEqual({ value: 1150, suitability: 0.9 });
  });
});
