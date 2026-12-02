'use client';

import { Controller, useWatch } from 'react-hook-form';
import {
  Card,
  Checkbox,
  FormField,
  InfoHelp,
  Input,
  RadioGroup,
  RadioGroupItem,
} from '@ecosuitability/ui';
import { analysisHelp } from '../analysis/analysis-help';
import type { ConfigurationFormApi } from './configuration-form-model';

const featureHelp = {
  linear: 'Allows a steady rise or fall as the environmental value changes.',
  quadratic: 'Allows curved relationships, including a peak or dip at intermediate values.',
  product: 'Allows the effect of one environmental variable to depend on another.',
  hinge: 'Allows the slope of the relationship to change at a particular value.',
  threshold: 'Allows the relationship to change abruptly at a cutoff value.',
} as const;

export const ModelConfigurationFields: React.FC<{ form: ConfigurationFormApi }> = ({ form }) => {
  const coveragePolicy = useWatch({
    control: form.control,
    name: 'inputValidation.coveragePolicy',
  });
  const featureClasses = useWatch({ control: form.control, name: 'model.featureClasses' }) ?? [];

  return (
    <div className="grid gap-6 xl:grid-cols-2">
      <Card className="space-y-5 p-6 sm:p-7">
        <h2 className="text-heading-3">Input policies</h2>
        <p className="text-sm text-muted-foreground">
          Choose what to do with unusable locations. Exact duplicate locations are always counted
          once.
        </p>
        <Controller
          control={form.control}
          name="inputValidation.coordinatePolicy"
          render={({ field }) => (
            <FormField
              htmlFor="coordinate-policy"
              label="Invalid coordinates"
              description="Reject the dataset to correct it first, or continue using the valid locations."
              group
              help={analysisHelp.invalidCoordinates}
            >
              {({ labelId, describedBy }) => (
                <RadioGroup
                  id="coordinate-policy"
                  aria-labelledby={labelId}
                  aria-describedby={describedBy}
                  value={field.value}
                  onValueChange={field.onChange}
                  className="space-y-3"
                >
                  <label className="flex min-h-11 items-center gap-3">
                    <RadioGroupItem value="reject-all" />
                    Reject the dataset
                  </label>
                  <label className="flex min-h-11 items-center gap-3">
                    <RadioGroupItem value="exclude-invalid" />
                    Exclude invalid records
                  </label>
                </RadioGroup>
              )}
            </FormField>
          )}
        />
        <Controller
          control={form.control}
          name="inputValidation.coveragePolicy"
          render={({ field }) => (
            <FormField
              htmlFor="coverage-policy"
              label="Missing predictor coverage"
              description="Require a value from every layer at every location, or drop locations with missing values."
              group
              help={analysisHelp.uncovered}
            >
              {({ labelId, describedBy }) => (
                <RadioGroup
                  id="coverage-policy"
                  aria-labelledby={labelId}
                  aria-describedby={describedBy}
                  value={field.value}
                  onValueChange={(value) => {
                    field.onChange(value);
                    if (value === 'require-all') {
                      form.setValue('inputValidation.minimumCoveragePercent', 100, {
                        shouldValidate: true,
                      });
                    }
                  }}
                  className="space-y-3"
                >
                  <label className="flex min-h-11 items-center gap-3">
                    <RadioGroupItem value="require-all" />
                    Require all records
                  </label>
                  <label className="flex min-h-11 items-center gap-3">
                    <RadioGroupItem value="exclude-uncovered" />
                    Exclude uncovered records
                  </label>
                </RadioGroup>
              )}
            </FormField>
          )}
        />
        <FormField
          htmlFor="coverage"
          label="Minimum coverage percent"
          description="If you allow exclusions, set the minimum share of locations that must have data in every layer."
          help={analysisHelp.coverage}
        >
          {({ describedBy }) => (
            <Input
              id="coverage"
              aria-describedby={describedBy}
              type="number"
              min={80}
              max={100}
              disabled={coveragePolicy === 'require-all'}
              {...form.register('inputValidation.minimumCoveragePercent', { valueAsNumber: true })}
            />
          )}
        </FormField>
      </Card>
      <Card className="space-y-5 p-6 sm:p-7">
        <h2 className="text-heading-3">Sampling and model</h2>
        <p className="text-sm text-muted-foreground">
          The default model settings are a starting point if you are unsure what to change.
        </p>
        <FormField
          htmlFor="background"
          label="Background points"
          description="Start with 10,000. More points sample the study area more densely and can take longer to process."
          help={analysisHelp.background}
        >
          {({ describedBy }) => (
            <Input
              id="background"
              aria-describedby={describedBy}
              type="number"
              min={1000}
              max={100000}
              {...form.register('background.pointCount', { valueAsNumber: true })}
            />
          )}
        </FormField>
        <FormField
          htmlFor="regularization"
          label="Regularization multiplier"
          description="Start at 1. Increase it for a simpler fit, or decrease it to allow more detail."
          help={analysisHelp.regularization}
        >
          {({ describedBy }) => (
            <Input
              id="regularization"
              aria-describedby={describedBy}
              type="number"
              min={0.5}
              max={5}
              step={0.1}
              {...form.register('model.regularizationMultiplier', { valueAsNumber: true })}
            />
          )}
        </FormField>
        <FormField
          htmlFor="feature-classes"
          label="Feature classes"
          description="Keep the default selection if you are unsure which relationships to allow."
          group
          help={analysisHelp.features}
        >
          {({ labelId, describedBy }) => (
            <div
              id="feature-classes"
              role="group"
              aria-labelledby={labelId}
              aria-describedby={describedBy}
              className="grid gap-x-3 gap-y-1 sm:grid-cols-2"
            >
              {(['linear', 'quadratic', 'product', 'hinge', 'threshold'] as const).map(
                (feature) => {
                  const selected = featureClasses.includes(feature);
                  return (
                    <div className="flex items-center" key={feature}>
                      <label className="flex min-h-11 items-center gap-3 capitalize">
                        <Checkbox
                          checked={selected}
                          onCheckedChange={(checked) => {
                            const current = form.getValues('model.featureClasses') ?? [];
                            form.setValue(
                              'model.featureClasses',
                              checked
                                ? [...new Set([...current, feature])]
                                : current.filter((item) => item !== feature),
                              { shouldValidate: true }
                            );
                          }}
                        />
                        {feature}
                      </label>
                      <InfoHelp label={feature}>{featureHelp[feature]}</InfoHelp>
                    </div>
                  );
                }
              )}
            </div>
          )}
        </FormField>
      </Card>
    </div>
  );
};
