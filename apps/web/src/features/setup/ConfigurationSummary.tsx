import { Badge, Button, Card, cn } from '@ecosuitability/ui';
import { ArrowRight } from 'lucide-react';
import Link from 'next/link';
import { useFormState, useWatch, type DeepPartial } from 'react-hook-form';
import type { ConfigurationFormApi, ConfigurationFormInput } from './configuration-form-model';

type ConfigurationSummaryValues = DeepPartial<
  Pick<
    ConfigurationFormInput,
    'speciesName' | 'predictors' | 'studyArea' | 'background' | 'model' | 'validation'
  >
>;

type ConfigurationSummaryCardProps = {
  backHref: string;
  dirty: boolean;
  revision: number;
  saving: boolean;
  values: ConfigurationSummaryValues;
};

type ConfigurationSummaryProps = Omit<ConfigurationSummaryCardProps, 'dirty' | 'values'> & {
  control: ConfigurationFormApi['control'];
};

const integerFormat = new Intl.NumberFormat('en');

const joinWithLeadingCapital = (items: readonly (string | undefined)[]): string =>
  items
    .filter((item): item is string => Boolean(item))
    .map((item, index) => (index === 0 ? item.charAt(0).toUpperCase() + item.slice(1) : item))
    .join(', ');

const describeValidation = (validation: ConfigurationSummaryValues['validation']): string => {
  if (validation?.method === 'k-fold') {
    const folds = 'folds' in validation ? validation.folds : undefined;

    return `${folds ?? 5}-fold cross-validation`;
  }

  const testFraction =
    validation && 'testFraction' in validation ? validation.testFraction : undefined;

  return `${Math.round((testFraction ?? 0.2) * 100)}% held out for testing`;
};

const describeStudyArea = (studyArea: ConfigurationSummaryValues['studyArea']): string => {
  if (studyArea?.strategy === 'occurrence-buffer') {
    const bufferKm = 'bufferKm' in studyArea ? studyArea.bufferKm : undefined;

    return bufferKm ? `${bufferKm} km around occurrences` : 'Buffer around occurrences';
  }

  return studyArea?.strategy === 'automatic' ? 'Chosen automatically' : 'Where predictors overlap';
};

const ConfigurationSummaryCard: React.FC<ConfigurationSummaryCardProps> = ({
  backHref,
  dirty,
  revision,
  saving,
  values,
}) => {
  const predictorCount = values.predictors?.length ?? 0;
  const rows = [
    {
      label: 'Species',
      value: values.speciesName || 'Not set',
      italic: Boolean(values.speciesName),
    },
    {
      label: 'Predictors',
      value: `${predictorCount} ${predictorCount === 1 ? 'layer' : 'layers'}`,
    },
    { label: 'Study area', value: describeStudyArea(values.studyArea) },
    {
      label: 'Background',
      value: Number.isFinite(values.background?.pointCount)
        ? integerFormat.format(values.background!.pointCount!)
        : '—',
      mono: true,
    },
    {
      label: 'Features',
      value: `${joinWithLeadingCapital(values.model?.featureClasses ?? ['linear', 'quadratic', 'product', 'hinge'])} · β ${values.model?.regularizationMultiplier ?? 1}`,
    },
    { label: 'Evaluation', value: describeValidation(values.validation) },
  ];

  return (
    <Card className="flex flex-col gap-4 p-5">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-sm font-semibold">Summary</h2>
        {dirty ? (
          <Badge dot variant="warning">
            Unsaved changes
          </Badge>
        ) : null}
      </div>
      <ul aria-label="Current choices" className="flex flex-col divide-y divide-border text-sm">
        {rows.map(({ italic, label, mono, value }) => (
          <li className="flex justify-between gap-3 py-2 first:pt-0" key={label}>
            <span className="text-muted-foreground">{label}</span>
            <span
              className={cn(
                'text-right font-medium',
                italic && 'font-serif italic',
                mono && 'font-mono text-data'
              )}
            >
              {value}
            </span>
          </li>
        ))}
      </ul>
      <Button loading={saving} size="lg" type="submit">
        Save and continue to Review
        {saving ? null : <ArrowRight aria-hidden="true" size={16} />}
      </Button>
      <div className="flex items-center justify-between text-xs text-muted-foreground">
        <span>{revision > 0 ? `Saved as revision ${revision}` : 'Not saved yet'}</span>
        <Button asChild size="sm" variant="ghost">
          <Link href={backHref}>Back</Link>
        </Button>
      </div>
    </Card>
  );
};

// Owns the form subscription so typing re-renders only the summary, not every field.
export const ConfigurationSummary: React.FC<ConfigurationSummaryProps> = ({
  control,
  ...props
}) => {
  const values = useWatch({ control });
  const { isDirty } = useFormState({ control });

  return <ConfigurationSummaryCard {...props} dirty={isDirty} values={values} />;
};
