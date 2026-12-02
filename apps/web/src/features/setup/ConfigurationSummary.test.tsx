import { cleanup, render, screen, within } from '@testing-library/react';
import { useEffect } from 'react';
import { useForm } from 'react-hook-form';
import { afterEach, describe, expect, it } from 'vitest';
import { ConfigurationSummary } from './ConfigurationSummary';
import type { ConfigurationFormInput } from './configuration-form-model';

const values = {
  speciesName: 'Lynx lynx',
  predictors: [
    { datasetId: 'ds_1', variableName: 'bio1', type: 'continuous' },
    { datasetId: 'ds_2', variableName: 'bio12', type: 'continuous' },
  ],
  studyArea: { strategy: 'occurrence-buffer', bufferKm: 150 },
  background: { strategy: 'random', pointCount: 10000 },
  model: { featureClasses: ['linear', 'hinge'], regularizationMultiplier: 1.5 },
  validation: { method: 'k-fold', folds: 5 },
} as unknown as ConfigurationFormInput;

type HarnessProps = {
  edit?: boolean;
};

const Harness: React.FC<HarnessProps> = ({ edit = false }) => {
  const form = useForm<ConfigurationFormInput>({ defaultValues: values });

  useEffect(() => {
    if (edit) {
      form.setValue('speciesName', 'Felis silvestris', { shouldDirty: true });
    }
  }, [edit, form]);

  return (
    <ConfigurationSummary
      backHref="/analyses/a/setup/validation"
      control={form.control as never}
      revision={2}
      saving={false}
    />
  );
};

describe('ConfigurationSummary', () => {
  afterEach(cleanup);

  it('summarises the chosen settings', () => {
    render(<Harness />);

    const summary = screen.getByRole('list', { name: 'Current choices' });
    expect(within(summary).getByText('Lynx lynx')).toBeDefined();
    expect(within(summary).getByText('2 layers')).toBeDefined();
    expect(within(summary).getByText('150 km around occurrences')).toBeDefined();
    expect(within(summary).getByText('Linear, hinge · β 1.5')).toBeDefined();
    expect(within(summary).getByText('5-fold cross-validation')).toBeDefined();
    expect(within(summary).getByText('10,000')).toBeDefined();
    expect(screen.getByText('Saved as revision 2')).toBeDefined();
    expect(screen.getByRole('link', { name: 'Back' }).getAttribute('href')).toBe(
      '/analyses/a/setup/validation'
    );
  });

  it('flags unsaved changes as the user edits', async () => {
    render(<Harness edit />);

    expect(await screen.findByText('Unsaved changes')).toBeDefined();
    expect(screen.getByText('Felis silvestris')).toBeDefined();
    expect(screen.getByRole('button', { name: 'Save and continue to Review' })).toBeDefined();
  });
});
