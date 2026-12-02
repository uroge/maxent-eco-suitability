'use client';

import { Alert } from '@ecosuitability/ui';
import type { PredictorUploadReason, PreparedPredictor } from '../raster/prepare-predictor-uploads';
import type { UploadPreparation } from './useUploadPreparation';

type UploadPreparationSummaryProps = {
  preparation: UploadPreparation;
};

const reasons: Record<PredictorUploadReason, string> = {
  'not-tiff': 'it could not be read as a GeoTIFF; the scientific checks will explain why',
  malformed: 'its GeoTIFF header could not be read; the scientific checks will explain why',
  'single-strip': 'it is stored as one block',
  'multi-image': 'it holds several images',
  rotated: 'its grid is rotated',
  'multi-band': 'it has more than one band',
  unplaceable: 'it is not in longitude and latitude',
  'no-overlap': 'it does not seem to cover the occurrences',
  'whole-area': 'the occurrences need the whole file',
  'small-saving': 'the area around the occurrences is most of the file',
  'large-study-area': 'the study area would use the whole file',
  archive: 'ZIP archives are uploaded as they are',
  'no-occurrences': 'no occurrence file is selected',
  'occurrence-format': 'occurrences in this format are read only by the scientific checks',
  'occurrence-columns': 'the occurrence file has no clear longitude and latitude columns',
  failed: 'it could not be prepared',
};

// Reasons that suggest a problem the scientific checks will probably report.
const warnings = new Set<PredictorUploadReason>(['not-tiff', 'malformed', 'no-overlap']);

const megabytes = (bytes: number): string =>
  `${new Intl.NumberFormat(undefined, { maximumFractionDigits: 1 }).format(bytes / 1e6)} MB`;

const dimensions = (predictor: PreparedPredictor): string | null =>
  predictor.dimensions
    ? `${predictor.dimensions.width.toLocaleString()} × ${predictor.dimensions.height.toLocaleString()} cells`
    : null;

export const UploadPreparationSummary: React.FC<UploadPreparationSummaryProps> = ({
  preparation,
}) => {
  if (preparation.status === 'idle') {
    return null;
  }
  if (preparation.status === 'preparing') {
    return (
      <p className="mt-4 text-sm text-muted-foreground" role="status">
        Preparing the predictors…
      </p>
    );
  }
  const original = preparation.predictors.reduce((total, item) => total + item.original.size, 0);
  const upload = preparation.predictors.reduce((total, item) => total + item.file.size, 0);
  const flagged = preparation.predictors.filter(
    (item) => item.reason !== undefined && warnings.has(item.reason)
  );

  return (
    <section aria-labelledby="upload-preparation-heading" className="mt-5">
      <h3 className="text-sm font-semibold" id="upload-preparation-heading">
        What will be uploaded
      </h3>
      <p className="mt-1 text-sm" role="status">
        {upload < original
          ? `${megabytes(upload)} of ${megabytes(original)}, only the area around the occurrences.`
          : `${megabytes(original)}, the whole files.`}
      </p>
      <ul className="mt-3 space-y-2 text-sm">
        {preparation.predictors.map((item) => (
          <li key={`${item.original.name}:${item.original.size}`}>
            <span className="font-mono text-xs">{item.original.name}</span>
            {dimensions(item) ? (
              <span className="text-muted-foreground"> · {dimensions(item)}</span>
            ) : null}
            <span className="block text-muted-foreground">
              {item.reason
                ? `Whole file, ${megabytes(item.original.size)}, because ${reasons[item.reason]}.`
                : `${megabytes(item.file.size)} of ${megabytes(item.original.size)}.`}
            </span>
          </li>
        ))}
      </ul>
      {flagged.length > 0 ? (
        <Alert className="mt-3" variant="warning">
          Check {flagged.map((item) => item.original.name).join(', ')} before uploading. These are
          early hints; preflight makes the final checks.
        </Alert>
      ) : null}
    </section>
  );
};
