'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type { UploadDatasetFormat } from '@ecosuitability/contracts';
import {
  preparePredictorUploads,
  type PreparedPredictor,
} from '../raster/prepare-predictor-uploads';

export type UploadPreparation = {
  status: 'idle' | 'preparing' | 'ready';
  predictors: PreparedPredictor[];
};

type Selection = {
  format: UploadDatasetFormat;
  occurrenceFiles: File[];
  predictorFiles: File[];
};

const sameSelection = (left: Selection | undefined, right: Selection): boolean =>
  left !== undefined &&
  left.format === right.format &&
  left.occurrenceFiles === right.occurrenceFiles &&
  left.predictorFiles === right.predictorFiles;

const prepare = (selection: Selection) =>
  preparePredictorUploads(
    selection.occurrenceFiles.length
      ? { format: selection.format, files: selection.occurrenceFiles }
      : undefined,
    selection.predictorFiles
  );

/**
 * Prepares the selected predictors in the background as soon as they are chosen, so the summary
 * can show what will be uploaded. `prepared` returns the result for the current selection,
 * waiting for it or preparing again if the selection changed.
 */
export const useUploadPreparation = (
  format: UploadDatasetFormat,
  occurrenceFiles: File[],
  predictorFiles: File[]
) => {
  const [finished, setFinished] = useState<{
    selection: Selection;
    predictors: PreparedPredictor[];
  }>();
  const started = useRef<{ selection: Selection; result: Promise<PreparedPredictor[]> }>(undefined);

  const resultFor = useCallback((selection: Selection) => {
    if (sameSelection(started.current?.selection, selection)) {
      return started.current!.result;
    }
    const result = prepare(selection);
    started.current = { selection, result };
    return result;
  }, []);

  useEffect(() => {
    if (predictorFiles.length === 0) {
      return;
    }
    const selection = { format, occurrenceFiles, predictorFiles };
    let active = true;
    void resultFor(selection).then((predictors) => {
      if (active) {
        setFinished({ selection, predictors });
      }
    });
    return () => {
      active = false;
    };
  }, [format, occurrenceFiles, predictorFiles, resultFor]);

  const selection = { format, occurrenceFiles, predictorFiles };
  const preparation: UploadPreparation =
    predictorFiles.length === 0
      ? { status: 'idle', predictors: [] }
      : finished && sameSelection(finished.selection, selection)
        ? { status: 'ready', predictors: finished.predictors }
        : { status: 'preparing', predictors: [] };

  const prepared = useCallback(
    () => resultFor({ format, occurrenceFiles, predictorFiles }),
    [format, occurrenceFiles, predictorFiles, resultFor]
  );

  return { preparation, prepared };
};
