// Filename patterns that usually mean future-climate projections. The scientific runtime uses the
// same patterns, so keep both in step.
const futureClimatePatterns = [
  // WorldClim 1.4 CMIP5 names such as he85bi50: model, scenario, variable, and year.
  /^[a-z]{2}(26|45|60|85)(bi|pr|tn|tx)(50|70)/,
  /(^|[^a-z0-9])(rcp|ssp)[-_]?\d{2,3}/,
  /(^|[^a-z0-9])ssp[1-5][-_]?\d\.?\d/,
  /(^|[^a-z0-9])(cmip[56]|future|projected)([^a-z0-9]|$)/,
  /(^|[^0-9])20([3-9]\d|100)[-_](20([4-9]\d)|2100)([^0-9]|$)/,
  /(^|[^a-z0-9])(20[4-9]\d|2100)s?([^a-z0-9]|$)/,
];

export function looksLikeFutureClimate(filename: string): boolean {
  const name = filename.toLowerCase().replace(/\.[a-z0-9]+$/, '');
  return futureClimatePatterns.some((pattern) => pattern.test(name));
}

// A common rule of thumb for MaxEnt-style models.
export const minimumLocationsPerPredictor = 10;

export function fewLocationsWarning(locations: number, predictors: number): string | null {
  if (predictors === 0 || locations >= predictors * minimumLocationsPerPredictor) {
    return null;
  }
  return `${locations} usable locations for ${predictors} predictors is fewer than ${minimumLocationsPerPredictor} per predictor, so the model may overfit. Consider fewer predictors.`;
}

export const futureClimateWarning = (names: string[]): string =>
  `${names.join(', ')} ${names.length === 1 ? 'looks' : 'look'} like future-climate ${names.length === 1 ? 'layer' : 'layers'}, judging only by the filename. Occurrences describe past or present conditions, and the app cannot train on current climate and then project to the future.`;
