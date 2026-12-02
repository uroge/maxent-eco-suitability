'use client';

import { Controller, useWatch } from 'react-hook-form';
import {
  Alert,
  Card,
  FormField,
  InfoHelp,
  Input,
  RadioGroup,
  RadioGroupItem,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@ecosuitability/ui';
import { analysisHelp } from '../analysis/analysis-help';
import { noSelection, type ConfigurationFormApi } from './configuration-form-model';

export const EvaluationConfigurationFields: React.FC<{ form: ConfigurationFormApi }> = ({
  form,
}) => {
  const method = useWatch({ control: form.control, name: 'validation.method' });
  const terrain = useWatch({ control: form.control, name: 'visualization.terrain' });
  const predictors = useWatch({ control: form.control, name: 'predictors' }) ?? [];

  return (
    <div className="grid gap-6 xl:grid-cols-2">
      <Card className="space-y-5 p-6 sm:p-7">
        <h2 className="text-heading-3">
          <span id="evaluation-label">Evaluation</span>{' '}
          <InfoHelp label="Evaluation">{analysisHelp.evaluation}</InfoHelp>
        </h2>
        <p className="text-sm text-muted-foreground" id="evaluation-description">
          Use a train/test split for one check on reserved data. Choose K-fold to repeat the check
          with a different group each time.
        </p>
        <Controller
          control={form.control}
          name="validation.method"
          render={({ field }) => (
            <RadioGroup
              aria-labelledby="evaluation-label"
              aria-describedby="evaluation-description"
              value={field.value}
              onValueChange={field.onChange}
              className="space-y-3"
            >
              <label className="flex min-h-11 items-center gap-3">
                <RadioGroupItem value="train-test-split" />
                Train/test split
              </label>
              <label className="flex min-h-11 items-center gap-3">
                <RadioGroupItem value="k-fold" />
                K-fold evaluation
              </label>
            </RadioGroup>
          )}
        />
        {method === 'k-fold' ? (
          <FormField
            htmlFor="folds"
            label="Folds"
            description="Choose how many groups to make. Each group takes one turn as the test set."
            help="Five folds use about one fifth of the data for each test and the other four fifths for training."
          >
            {({ describedBy }) => (
              <Input
                id="folds"
                aria-describedby={describedBy}
                type="number"
                min={2}
                max={10}
                {...form.register('validation.folds', { valueAsNumber: true })}
              />
            )}
          </FormField>
        ) : (
          <FormField
            htmlFor="test-fraction"
            label="Held-out fraction"
            description="Enter the share to save for testing as a decimal. For example, 0.20 saves 20%."
            help="The model learns from the remaining share. The reserved data are used to check its predictions."
          >
            {({ describedBy }) => (
              <Input
                id="test-fraction"
                aria-describedby={describedBy}
                type="number"
                min={0.1}
                max={0.5}
                step={0.05}
                {...form.register('validation.testFraction', { valueAsNumber: true })}
              />
            )}
          </FormField>
        )}
        <FormField
          htmlFor="seed"
          label="Random seed"
          description="Keep the same number when comparing runs with the same inputs."
          help={analysisHelp.seed}
        >
          {({ describedBy }) => (
            <Input
              id="seed"
              aria-describedby={describedBy}
              className="font-mono"
              type="number"
              {...form.register('seed', { valueAsNumber: true })}
            />
          )}
        </FormField>
      </Card>
      <Card className="space-y-5 p-6 sm:p-7">
        <h2 className="text-heading-3">Optional 3D terrain</h2>
        <Controller
          control={form.control}
          name="visualization.terrain"
          render={({ field }) => (
            <FormField
              htmlFor="terrain-source"
              label="Elevation source"
              description="Choose an elevation layer measured in metres, or leave 3D terrain disabled."
              help={analysisHelp.terrain}
            >
              {({ describedBy }) => (
                <Select
                  value={field.value?.datasetId ?? noSelection}
                  onValueChange={(value) =>
                    field.onChange(
                      value === noSelection
                        ? null
                        : { datasetId: value, semanticType: 'elevation', unit: 'metres' }
                    )
                  }
                >
                  <SelectTrigger id="terrain-source" aria-describedby={describedBy}>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value={noSelection}>Terrain disabled</SelectItem>
                    {predictors
                      .filter((predictor) => predictor.type === 'continuous')
                      .map((predictor) => (
                        <SelectItem key={predictor.datasetId} value={predictor.datasetId}>
                          {predictor.variableName || predictor.datasetId}
                        </SelectItem>
                      ))}
                  </SelectContent>
                </Select>
              )}
            </FormField>
          )}
        />
        {terrain ? (
          <Alert variant="warning">
            The app checks that the selected elevation layer can be used for 3D terrain.
          </Alert>
        ) : null}
      </Card>
    </div>
  );
};
