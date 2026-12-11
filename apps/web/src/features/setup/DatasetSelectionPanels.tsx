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
import { analysisHelp } from '../analysis/analysis-help';
import { Dropzone } from './Dropzone';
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
  <div className="flex flex-col gap-6">
    {!hasOccurrence ? (
      <Card className="p-6 sm:p-7">
        <h2 className="text-heading-3">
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
        <div className="mt-5">
          <Dropzone
            accept={formatAccept(format)}
            files={occurrenceFiles}
            hint={
              format === 'shapefile'
                ? 'Select all Shapefile components with the same base name'
                : 'One file · WGS 84 coordinates'
            }
            label={`Choose occurrence file${format === 'shapefile' ? 's' : ''}`}
            multiple={format === 'shapefile'}
            onFilesChange={onOccurrenceFilesChange}
          />
        </div>
      </Card>
    ) : (
      <Card className="p-6 sm:p-7">
        <h2 className="text-heading-3">
          Occurrence records{' '}
          <InfoHelp label="Occurrence records">{analysisHelp.occurrence}</InfoHelp>
        </h2>
        <p className="mt-2 text-sm text-muted-foreground">
          An occurrence dataset is attached. Use Replace above to preserve it until a new upload is
          verified.
        </p>
      </Card>
    )}
    <Card className="p-6 sm:p-7">
      <h2 className="text-heading-3">
        Environmental predictors{' '}
        <InfoHelp label="Environmental predictors">{analysisHelp.predictor}</InfoHelp>
      </h2>
      <p className="mt-2 text-sm text-muted-foreground">
        Choose at least one environmental map covering your observation locations. Upload each layer
        as a GeoTIFF (.tif or .tiff) or a ZIP containing one GeoTIFF.
      </p>
      <div className="mt-5">
        <Dropzone
          accept=".tif,.tiff,.zip,image/tiff,application/zip"
          files={predictorFiles}
          hint="GeoTIFF or ZIP with one GeoTIFF · clipped to your study area in the browser"
          label="Choose predictor files"
          multiple
          onFilesChange={onPredictorFilesChange}
        />
      </div>
      <FutureClimateWarning names={predictorFiles.map((file) => file.name)} />
      {preparation ? <UploadPreparationSummary preparation={preparation} /> : null}
      <PredictorPreviews files={predictorFiles} />
    </Card>
  </div>
);
