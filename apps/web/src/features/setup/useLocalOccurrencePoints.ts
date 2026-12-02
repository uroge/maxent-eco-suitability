'use client';

import { useEffect, useState } from 'react';
import { occurrencePoints } from '../raster/occurrence-points';

type Position = [number, number];

type LocalPoints = {
  files: readonly File[];
  points: Position[] | null;
};

/** Reads the newly selected occurrence files in the browser to preview their locations. */
export const useLocalOccurrencePoints = (
  format: string,
  files: readonly File[]
): Position[] | null => {
  const [result, setResult] = useState<LocalPoints>({ files: [], points: null });

  useEffect(() => {
    if (files.length === 0) {
      return;
    }

    let cancelled = false;
    occurrencePoints(format, files).then(
      (points) => {
        if (!cancelled) {
          setResult({ files, points: points?.length ? points : null });
        }
      },
      () => {
        if (!cancelled) {
          setResult({ files, points: null });
        }
      }
    );

    return () => {
      cancelled = true;
    };
  }, [files, format]);

  return result.files === files ? result.points : null;
};
