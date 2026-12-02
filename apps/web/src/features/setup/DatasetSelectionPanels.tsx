'use client';

import {
  Card,
  FormField,
  InfoHelp,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@ecosuitability/ui';
import { UploadCloud } from 'lucide-react';
import { analysisHelp } from '../analysis/analysis-help';
import { formatAccept } from './data-upload-model';
import { PredictorPreviews } from './PredictorPreviews';
import { FutureClimateWarning } from './FutureClimateWarning';
import type { OccurrenceFormat } from './upload-workflow-machine';
import { UploadPreparationSummary } from './UploadPreparationSummary';
import type { UploadPreparation } from './useUploadPreparation';

type DatasetSelectionPanelsProps = {
  format: OccurrenceFormat;
  hasOccurrence: boolean;
  occurrenceFiles: File[];
  onFormatChange: (format: OccurrenceFormat) => void;
  onOccurrenceFilesChange: (files: File[]) => void;
  onPredictorFilesChange: (files: File[]) => void;
  predictorFiles: File[];
  preparation?: UploadPreparation;
};

export const DatasetSelectionPanels: React.FC<DatasetSelectionPanelsProps> = ({
  format,
  hasOccurrence,
  occurrenceFiles,
  onFormatChange,
  onOccurrenceFilesChange,
  onPredictorFilesChange,
  predictorFiles,
  preparation,
}) => (
  <div className="grid gap-6 lg:grid-cols-2">
    {!hasOccurrence ? (
      <Card className="p-6">
        <h2 className="text-lg font-semibold">
          Occurrence records{' '}
          <InfoHelp label="Occurrence records">{analysisHelp.occurrence}</InfoHelp>
        </h2>
        <FormField
          className="mt-3"
          htmlFor="occurrence-format"
          label="Occurrence format"
          description="Match your file type. Use CSV or XLSX for a table with coordinate columns."
          help="GeoJSON, GeoPackage, and Shapefile store locations as map points. A Shapefile uses several files with the same base name."
        >
          {({ describedBy }) => (
            <Select
              value={format}
              onValueChange={(value) => onFormatChange(value as OccurrenceFormat)}
            >
              <SelectTrigger id="occurrence-format" aria-describedby={describedBy}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="csv">CSV</SelectItem>
                <SelectItem value="xlsx">XLSX</SelectItem>
                <SelectItem value="geojson">GeoJSON</SelectItem>
                <SelectItem value="gpkg">GeoPackage</SelectItem>
                <SelectItem value="shapefile">Shapefile components</SelectItem>
              </SelectContent>
            </Select>
          )}
        </FormField>
        <label className="mt-5 flex min-h-32 cursor-pointer flex-col items-center justify-center rounded-xl border border-dashed border-border-strong bg-surface-subtle p-5 text-center text-sm">
          <UploadCloud className="mb-2 text-primary" />
          Choose occurrence file{format === 'shapefile' ? 's' : ''}
          <span className="mt-1 text-xs text-muted-foreground">
            {occurrenceFiles.map((file) => file.name).join(', ') || 'No local file selected'}
          </span>
          <input
            accept={formatAccept(format)}
            className="sr-only"
            multiple={format === 'shapefile'}
            type="file"
            onChange={(event) => onOccurrenceFilesChange(Array.from(event.target.files ?? []))}
          />
        </label>
      </Card>
    ) : (
      <Card className="p-6">
        <h2 className="text-lg font-semibold">
          Occurrence records{' '}
          <InfoHelp label="Occurrence records">{analysisHelp.occurrence}</InfoHelp>
        </h2>
        <p className="mt-2 text-sm text-muted-foreground">
          An occurrence dataset is attached. Use Replace above to preserve it until a new upload is
          verified.
        </p>
      </Card>
    )}
    <Card className="p-6">
      <h2 className="text-lg font-semibold">
        Environmental predictors{' '}
        <InfoHelp label="Environmental predictors">{analysisHelp.predictor}</InfoHelp>
      </h2>
      <p className="mt-2 text-sm text-muted-foreground">
        Choose at least one environmental map covering your observation locations. Upload each layer
        as a GeoTIFF (.tif or .tiff) or a ZIP containing one GeoTIFF.
      </p>
      <label className="mt-5 flex min-h-32 cursor-pointer flex-col items-center justify-center rounded-xl border border-dashed border-border-strong bg-surface-subtle p-5 text-center text-sm">
        <UploadCloud className="mb-2 text-primary" />
        Choose predictor files
        <span className="mt-1 text-xs text-muted-foreground">
          {predictorFiles.map((file) => file.name).join(', ') || 'No local files selected'}
        </span>
        <input
          accept=".tif,.tiff,.zip,image/tiff,application/zip"
          className="sr-only"
          multiple
          type="file"
          onChange={(event) => onPredictorFilesChange(Array.from(event.target.files ?? []))}
        />
      </label>
      <FutureClimateWarning names={predictorFiles.map((file) => file.name)} />
      {preparation ? <UploadPreparationSummary preparation={preparation} /> : null}
      <PredictorPreviews files={predictorFiles} />
    </Card>
  </div>
);
