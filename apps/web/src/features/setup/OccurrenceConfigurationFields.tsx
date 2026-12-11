'use client';

import { Controller, useWatch } from 'react-hook-form';
import type { AnalysisInputProfile } from '@ecosuitability/contracts';
import {
  Card,
  FormField,
  Input,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@ecosuitability/ui';
import {
  noSelection,
  sourceFallback,
  type ConfigurationFormApi,
  type InputDataset,
} from './configuration-form-model';

type OccurrenceConfigurationFieldsProps = {
  form: ConfigurationFormApi;
  occurrence?: InputDataset;
  profile: AnalysisInputProfile;
};

export const OccurrenceConfigurationFields: React.FC<OccurrenceConfigurationFieldsProps> = ({
  form,
  occurrence,
  profile,
}) => {
  const worksheet = useWatch({ control: form.control, name: 'occurrence.worksheet' });
  const layer = useWatch({ control: form.control, name: 'occurrence.layer' });
  const sources = profile.occurrence.sources.length
    ? profile.occurrence.sources
    : [sourceFallback(profile)];
  const selectedSource = sources.find((item) => item.source === (worksheet || layer)) ?? sources[0];

  return (
    <Card className="grid gap-5 p-6 sm:p-7 xl:grid-cols-2">
      <div className="xl:col-span-2">
        <h2 className="text-heading-3">Occurrences</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Which records describe the species, and where their coordinates are.
        </p>
      </div>
      <FormField
        htmlFor="species"
        label="Species name"
        description="If you choose a species column, enter the name as it appears in that column."
        error={form.formState.errors.speciesName?.message}
      >
        {({ describedBy }) => (
          <Input
            id="species"
            aria-describedby={describedBy}
            invalid={Boolean(form.formState.errors.speciesName)}
            {...form.register('speciesName')}
          />
        )}
      </FormField>
      {occurrence?.dataset.format === 'xlsx' ? (
        <Controller
          control={form.control}
          name="occurrence.worksheet"
          render={({ field }) => (
            <FormField
              htmlFor="worksheet"
              label="Worksheet"
              description="Choose the spreadsheet tab that contains the observation rows."
              help="Only the selected worksheet supplies locations for this analysis."
            >
              {({ describedBy }) => (
                <Select value={field.value} onValueChange={field.onChange}>
                  <SelectTrigger id="worksheet" aria-describedby={describedBy}>
                    <SelectValue placeholder="Select worksheet" />
                  </SelectTrigger>
                  <SelectContent>
                    {sources.map((source) =>
                      source.source ? (
                        <SelectItem key={source.source} value={source.source}>
                          {source.source}
                        </SelectItem>
                      ) : null
                    )}
                  </SelectContent>
                </Select>
              )}
            </FormField>
          )}
        />
      ) : null}
      {occurrence?.dataset.format === 'gpkg' ? (
        <Controller
          control={form.control}
          name="occurrence.layer"
          render={({ field }) => (
            <FormField
              htmlFor="gpkg-layer"
              label="GeoPackage point layer"
              description="Choose the layer with a point for each observation."
              help="A GeoPackage can hold several maps or tables in one file. Select the point layer with the locations you want to model."
            >
              {({ describedBy }) => (
                <Select value={field.value ?? ''} onValueChange={field.onChange}>
                  <SelectTrigger id="gpkg-layer" aria-describedby={describedBy}>
                    <SelectValue placeholder="Select layer" />
                  </SelectTrigger>
                  <SelectContent>
                    {sources.map((source) =>
                      source.source ? (
                        <SelectItem key={source.source} value={source.source}>
                          {source.source}
                        </SelectItem>
                      ) : null
                    )}
                  </SelectContent>
                </Select>
              )}
            </FormField>
          )}
        />
      ) : null}
      {occurrence?.dataset.format === 'csv' || occurrence?.dataset.format === 'xlsx' ? (
        <>
          <Controller
            control={form.control}
            name="occurrence.longitudeColumn"
            render={({ field }) => (
              <FormField
                htmlFor="longitude-column"
                label="Longitude column"
                description="Choose the column for east–west position, often called longitude or lon."
                help="Use decimal degrees. Positive values are east of Greenwich, and negative values are west."
              >
                {({ describedBy }) => (
                  <Select value={field.value} onValueChange={field.onChange}>
                    <SelectTrigger id="longitude-column" aria-describedby={describedBy}>
                      <SelectValue placeholder="Select longitude" />
                    </SelectTrigger>
                    <SelectContent>
                      {selectedSource?.columns.map((column) => (
                        <SelectItem key={column} value={column}>
                          {column}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              </FormField>
            )}
          />
          <Controller
            control={form.control}
            name="occurrence.latitudeColumn"
            render={({ field }) => (
              <FormField
                htmlFor="latitude-column"
                label="Latitude column"
                description="Choose the column for north–south position, often called latitude or lat."
                help="Use decimal degrees. Positive values are north of the equator, and negative values are south."
              >
                {({ describedBy }) => (
                  <Select value={field.value} onValueChange={field.onChange}>
                    <SelectTrigger id="latitude-column" aria-describedby={describedBy}>
                      <SelectValue placeholder="Select latitude" />
                    </SelectTrigger>
                    <SelectContent>
                      {selectedSource?.columns.map((column) => (
                        <SelectItem key={column} value={column}>
                          {column}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              </FormField>
            )}
          />
          <Controller
            control={form.control}
            name="occurrence.speciesColumn"
            render={({ field }) => (
              <FormField
                htmlFor="species-column"
                label="Species column"
                description="Optional. If your file contains several species, filter the file to one species before uploading."
                help="If you select this column, the app checks every nonblank species name against the name above."
              >
                {({ describedBy }) => (
                  <Select
                    value={field.value ?? noSelection}
                    onValueChange={(value) =>
                      field.onChange(value === noSelection ? undefined : value)
                    }
                  >
                    <SelectTrigger id="species-column" aria-describedby={describedBy}>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value={noSelection}>Not specified</SelectItem>
                      {selectedSource?.columns.map((column) => (
                        <SelectItem key={column} value={column}>
                          {column}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              </FormField>
            )}
          />
        </>
      ) : null}
    </Card>
  );
};
