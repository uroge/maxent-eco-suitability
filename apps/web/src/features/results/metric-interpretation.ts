type Interpretation = {
  label: string;
  tone: 'success' | 'warning' | 'error';
};

type AucBand = Interpretation & {
  min: number;
};

/**
 * Conventional AUC bands (Swets 1988; Hosmer & Lemeshow), best first: 0.9+ excellent,
 * 0.8+ good, 0.7+ acceptable, below that poor. The methodology page renders the same list.
 */
export const aucBands: readonly AucBand[] = [
  { label: 'Excellent discrimination', min: 0.9, tone: 'success' },
  { label: 'Good discrimination', min: 0.8, tone: 'success' },
  { label: 'Acceptable discrimination', min: 0.7, tone: 'warning' },
  { label: 'Poor discrimination', min: 0, tone: 'error' },
];

/** The AUC range a band covers: its lower bound up to the next band's, e.g. "0.80–0.90". */
export const aucBandRange = (index: number): string => {
  const lower = aucBands[index]?.min ?? 0;
  const upper = aucBands[index - 1]?.min;

  if (upper === undefined) {
    return `≥ ${lower.toFixed(2)}`;
  }

  return lower === 0 ? `< ${upper.toFixed(2)}` : `${lower.toFixed(2)}–${upper.toFixed(2)}`;
};

export const aucInterpretation = (auc: number): Interpretation => {
  const band = aucBands.find(({ min }) => auc >= min);

  // Only NaN or a negative value matches no band.
  return band
    ? { label: band.label, tone: band.tone }
    : { label: 'Poor discrimination', tone: 'error' };
};
