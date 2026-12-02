import { describe, expect, it } from 'vitest';
import { featuredResponseCurve, formatPredictorValue, rankImportance } from './importance-ranking';

const variables = [
  { variable: 'landcover', importance: 0.5, percent: 50 },
  { variable: 'elevation', importance: 0.3, percent: 30 },
  { variable: 'bio12', importance: 0.2, percent: 20 },
];

const curve = (variable: string, type: 'continuous' | 'categorical') => ({
  variable,
  type,
  values: [0, 1],
  suitability: [0.2, 0.8],
});

describe('importance ranking', () => {
  it('ranks variables by share', () => {
    expect(rankImportance([...variables].reverse()).map(({ variable }) => variable)).toEqual([
      'landcover',
      'elevation',
      'bio12',
    ]);
  });

  it('features the most important continuous curve, skipping categorical ones', () => {
    expect(
      featuredResponseCurve(variables, [
        curve('landcover', 'categorical'),
        curve('bio12', 'continuous'),
        curve('elevation', 'continuous'),
      ])?.variable
    ).toBe('elevation');
  });

  it('formats predictor values without scientific notation', () => {
    expect(formatPredictorValue(1150)).toBe('1,150');
    expect(formatPredictorValue(0.123456)).toBe('0.123');
  });
});
