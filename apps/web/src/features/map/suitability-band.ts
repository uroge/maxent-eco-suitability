type SuitabilityBand = {
  label: string;
  tone: 'neutral' | 'information' | 'success';
};

// Thirds of the 0–1 scale; they describe the score, not the published threshold.
export const suitabilityBand = (value: number): SuitabilityBand => {
  if (value < 1 / 3) {
    return { label: 'Low suitability', tone: 'neutral' };
  }

  return value < 2 / 3
    ? { label: 'Moderate suitability', tone: 'information' }
    : { label: 'High suitability', tone: 'success' };
};
