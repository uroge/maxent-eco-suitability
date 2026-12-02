'use client';

import { Controller, useWatch } from 'react-hook-form';
import type { AnalysisInputProfile } from '@ecosuitability/contracts';
import {
  Alert,
  Card,
  FormField,
  InfoHelp,
  Input,
  RadioGroup,
  RadioGroupItem,
} from '@ecosuitability/ui';
import { analysisHelp } from '../analysis/analysis-help';
import type { ConfigurationFormApi } from './configuration-form-model';
import { StudyAreaPreview } from './StudyAreaPreview';
import { studyAreaPreview } from './study-area-model';

type StudyAreaFieldsProps = {
  form: ConfigurationFormApi;
  profile: AnalysisInputProfile;
  // Set when predictors were uploaded only around the occurrences.
  uploadedBufferKm?: number;
};

const defaultBufferKm = 200;

const numberFormat = new Intl.NumberFormat(undefined, { maximumSignificantDigits: 3 });

export const StudyAreaFields: React.FC<StudyAreaFieldsProps> = ({
  form,
  profile,
  uploadedBufferKm,
}) => {
  const studyArea = useWatch({ control: form.control, name: 'studyArea' }) ?? {
    strategy: 'predictor-intersection' as const,
  };
  const model = studyAreaPreview(profile, studyArea);
  const automatic = studyAreaPreview(profile, { strategy: 'automatic' });
  const beyondUpload =
    uploadedBufferKm !== undefined &&
    (studyArea.strategy === 'predictor-intersection' ||
      (studyArea.strategy === 'occurrence-buffer' && studyArea.bufferKm > uploadedBufferKm));

  return (
    <Card className="p-6">
      <h2 className="text-lg font-semibold">
        Study area <InfoHelp label="Study area">{analysisHelp.studyArea}</InfoHelp>
      </h2>
      <div className="mt-5 grid gap-6 lg:grid-cols-2">
        <div className="space-y-4">
          <Controller
            control={form.control}
            name="studyArea"
            render={({ field }) => (
              <FormField
                htmlFor="study-area-strategy"
                label="Area used for background points and predictions"
                description="A smaller area changes the background points, so it changes the results."
                group
              >
                {({ labelId, describedBy }) => (
                  <RadioGroup
                    id="study-area-strategy"
                    aria-labelledby={labelId}
                    aria-describedby={describedBy}
                    className="space-y-3"
                    value={field.value?.strategy}
                    onValueChange={(strategy) => {
                      field.onChange(
                        strategy === 'occurrence-buffer'
                          ? {
                              strategy,
                              bufferKm: Math.round(automatic?.area?.bufferKm ?? defaultBufferKm),
                            }
                          : { strategy }
                      );
                    }}
                  >
                    <label className="flex min-h-10 items-center gap-3">
                      <RadioGroupItem value="automatic" />
                      Automatic
                    </label>
                    <label className="flex min-h-10 items-center gap-3">
                      <RadioGroupItem value="occurrence-buffer" />
                      Around the occurrences, with my own buffer
                    </label>
                    <label className="flex min-h-10 items-center gap-3">
                      <RadioGroupItem value="predictor-intersection" />
                      Everything the predictors share
                    </label>
                  </RadioGroup>
                )}
              </FormField>
            )}
          />
          {studyArea.strategy === 'occurrence-buffer' ? (
            <FormField
              htmlFor="study-area-buffer"
              label="Buffer in kilometres"
              error={
                form.formState.errors.studyArea ? 'Enter a buffer from 10 to 2,000 km.' : undefined
              }
            >
              <Input
                id="study-area-buffer"
                type="number"
                step="any"
                {...form.register('studyArea.bufferKm', { valueAsNumber: true })}
              />
            </FormField>
          ) : null}
          {beyondUpload ? (
            <Alert>
              The predictors were uploaded only for {Math.round(uploadedBufferKm)} km around the
              occurrences. To use a larger area, add the original predictor files again on the Data
              screen.
            </Alert>
          ) : null}
        </div>
        <div className="space-y-2">
          {model ? (
            <>
              <StudyAreaPreview model={model} />
              <p className="text-sm text-muted-foreground" role="status">
                {model.area
                  ? `About ${numberFormat.format(model.cells)} of ${numberFormat.format(model.totalCells)} cells, within ${Math.round(model.area.bufferKm)} km of the occurrence area.`
                  : `The whole shared area, ${numberFormat.format(model.totalCells)} cells.`}{' '}
                Preflight calculates the exact area.
              </p>
            </>
          ) : (
            <p className="text-sm text-muted-foreground" role="status">
              The study area can be previewed when all predictors use longitude and latitude.
              Preflight calculates it for every CRS.
            </p>
          )}
        </div>
      </div>
    </Card>
  );
};
