import type { AnalysisArtifactKind } from '@ecosuitability/contracts';

/** What each result file contains, in plain language. */
export const artifactDescriptions: Record<AnalysisArtifactKind, string> = {
  'execution-summary': 'Input checks, run details, and settings used to reproduce the analysis.',
  metrics: 'Model test scores and the data behind the evaluation charts.',
  'variable-importance': 'How much the model relied on each environmental layer.',
  'response-curves':
    'How the model score changes across the values of each environmental variable.',
  'suitability-raster': 'GeoTIFF for mapping the full range of suitability scores.',
  'suitability-threshold-raster': 'GeoTIFF for mapping which cells met the suitability cutoff.',
  occurrences: 'GeoJSON map of the observations used in the model.',
  background: 'GeoJSON map of the locations sampled for comparison.',
  'run-log': 'A record of each processing step.',
  'result-bundle': 'Download all nine result files and their verification details together.',
};
