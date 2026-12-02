type Interpretation = {
  label: string;
  tone: 'success' | 'warning' | 'error';
};

/**
 * Conventional AUC bands (Swets 1988; Hosmer & Lemeshow): 0.9+ excellent,
 * 0.8+ good, 0.7+ acceptable, below that poor.
 */
export const aucInterpretation = (auc: number): Interpretation => {
  if (auc >= 0.9) {
    return { label: 'Excellent discrimination', tone: 'success' };
  }

  if (auc >= 0.8) {
    return { label: 'Good discrimination', tone: 'success' };
  }

  return auc >= 0.7
    ? { label: 'Acceptable discrimination', tone: 'warning' }
    : { label: 'Poor discrimination', tone: 'error' };
};
