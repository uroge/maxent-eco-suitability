import type { StudyAreaConfiguration } from '@ecosuitability/contracts';

export function studyAreaLabel(studyArea: StudyAreaConfiguration): string {
  switch (studyArea.strategy) {
    case 'predictor-intersection':
      return 'Everything the predictors share';
    case 'automatic':
      return 'Automatic';
    case 'occurrence-buffer':
      return `Within ${studyArea.bufferKm.toLocaleString()} km of the occurrences`;
  }
}
