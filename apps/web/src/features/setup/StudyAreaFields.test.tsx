import { zodResolver } from '@hookform/resolvers/zod';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { useForm } from 'react-hook-form';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  analysisConfigurationSchema,
  type AnalysisConfiguration,
  type AnalysisInputProfile,
} from '@ecosuitability/contracts';
import {
  createDefaultConfiguration,
  type ConfigurationFormInput,
} from './configuration-form-model';
import { StudyAreaFields } from './StudyAreaFields';
import { studyAreaPreview, uploadedBufferKm } from './study-area-model';

const feature = (longitude: number, latitude: number) => ({
  type: 'Feature',
  geometry: { type: 'Point', coordinates: [longitude, latitude] },
  properties: {},
});

const raster = (bounds: [number, number, number, number], resolution = 1 / 24) => ({
  datasetId: 'ds_0123456789abcdef0123456789abcdef',
  crs: 'EPSG:4326',
  bounds,
  width: Math.round((bounds[2] - bounds[0]) / resolution),
  height: Math.round((bounds[3] - bounds[1]) / resolution),
  resolution: [resolution, resolution],
  bandCount: 1,
  nodata: null,
  alignedToReference: true,
});

const profileWith = (...rasters: ReturnType<typeof raster>[]) =>
  ({
    rasters,
    spatialPreview: {
      type: 'FeatureCollection',
      features: [feature(6.3, 45.04), feature(14.67, 46.83), feature(12.5, 47.17)],
    },
  }) as unknown as AnalysisInputProfile;

const global = raster([-180, -60, 180, 90]);

const Harness: React.FC<{
  profile: AnalysisInputProfile;
  onSave: (value: unknown) => void;
  uploadedBufferKm?: number;
}> = ({ profile, onSave, uploadedBufferKm }) => {
  const form = useForm<ConfigurationFormInput, unknown, AnalysisConfiguration>({
    resolver: zodResolver(analysisConfigurationSchema),
    defaultValues: {
      schemaVersion: 1,
      speciesName: 'Species',
      occurrence: { format: 'geojson' },
      predictors: [
        {
          datasetId: 'ds_0123456789abcdef0123456789abcdef',
          variableName: 'a',
          type: 'continuous',
        },
      ],
      studyArea: { strategy: 'automatic' },
      visualization: { terrain: null },
      seed: 1,
    },
  });
  return (
    <form onSubmit={form.handleSubmit((value) => onSave(value.studyArea))}>
      <StudyAreaFields form={form} profile={profile} uploadedBufferKm={uploadedBufferKm} />
      <button type="submit">Save</button>
    </form>
  );
};

describe('study area fields', () => {
  beforeEach(() => {
    vi.stubGlobal(
      'ResizeObserver',
      class {
        public observe(): void {}
        public unobserve(): void {}
        public disconnect(): void {}
      }
    );
  });

  afterEach(cleanup);

  it('shows the automatic area and lets the user set a buffer', async () => {
    const save = vi.fn();
    render(<Harness profile={profileWith(global)} onSave={save} />);
    expect(screen.getByText(/within 169 km of the occurrence area/)).toBeTruthy();
    expect(document.querySelector('[data-study-area]')).not.toBeNull();

    fireEvent.click(screen.getByRole('radio', { name: /my own buffer/ }));
    const buffer = await screen.findByLabelText<HTMLInputElement>('Buffer in kilometres');
    expect(buffer.value).toBe('169');
    fireEvent.change(buffer, { target: { value: '400' } });
    expect(await screen.findByText(/within 400 km/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() =>
      expect(save).toHaveBeenCalledWith({ strategy: 'occurrence-buffer', bufferKm: 400 })
    );

    fireEvent.click(screen.getByRole('radio', { name: 'Everything the predictors share' }));
    expect(await screen.findByText(/The whole shared area/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() =>
      expect(save).toHaveBeenLastCalledWith({ strategy: 'predictor-intersection' })
    );
  });

  it('explains when the chosen area needs more than the uploaded predictor subsets', async () => {
    render(<Harness profile={profileWith(global)} onSave={vi.fn()} uploadedBufferKm={254} />);
    const message = /uploaded only for 254 km around the occurrences/;
    expect(screen.queryByText(message)).toBeNull();

    fireEvent.click(screen.getByRole('radio', { name: /my own buffer/ }));
    const buffer = await screen.findByLabelText('Buffer in kilometres');
    fireEvent.change(buffer, { target: { value: '250' } });
    expect(screen.queryByText(message)).toBeNull();
    fireEvent.change(buffer, { target: { value: '300' } });
    expect(await screen.findByText(message)).toBeTruthy();

    fireEvent.click(screen.getByRole('radio', { name: 'Everything the predictors share' }));
    expect(await screen.findByText(message)).toBeTruthy();
  });

  it('finds the smallest buffer that the predictor subsets cover', () => {
    const file = (coveredBufferKm?: number) => ({
      derivation: coveredBufferKm === undefined ? undefined : { coveredBufferKm },
    });
    const inputs = (kind: string, ...files: ReturnType<typeof file>[]) => ({
      dataset: { kind },
      files,
    });
    expect(
      uploadedBufferKm({
        datasets: [
          inputs('occurrence', file(10)),
          inputs('predictor', file(300)),
          inputs('predictor', file(254)),
          inputs('predictor', file()),
        ],
      } as never)
    ).toBe(254);
    expect(uploadedBufferKm({ datasets: [inputs('predictor', file())] } as never)).toBeUndefined();
  });

  it('rejects a buffer outside the supported range', async () => {
    const save = vi.fn();
    render(<Harness profile={profileWith(global)} onSave={save} />);
    fireEvent.click(screen.getByRole('radio', { name: /my own buffer/ }));
    fireEvent.change(await screen.findByLabelText('Buffer in kilometres'), {
      target: { value: '5000' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(await screen.findByText('Enter a buffer from 10 to 2,000 km.')).toBeTruthy();
    expect(save).not.toHaveBeenCalled();
  });

  it('explains that a projected study area is calculated by preflight', () => {
    render(<Harness profile={profileWith(raster([4e6, 2e6, 5e6, 3e6], 1000))} onSave={vi.fn()} />);
    expect(screen.getByText(/Preflight calculates it for every CRS/)).toBeTruthy();
  });

  it('keeps inputs that already fit the occurrences', () => {
    const preview = studyAreaPreview(profileWith(raster([5, 44, 16, 48])), {
      strategy: 'automatic',
    });
    expect(preview?.area).toBeNull();
    expect(preview?.cells).toBe(264 * 96);
  });

  it('limits default background points to the estimated study area', () => {
    const coarse = profileWith(raster([-180, -60, 180, 90], 0.25));
    const configuration = createDefaultConfiguration(
      'an_0123456789abcdef0123456789abcdef',
      {
        inputs: {
          datasets: [
            { dataset: { kind: 'occurrence', format: 'geojson' }, files: [] },
            { dataset: { kind: 'predictor', id: 'ds_1' }, files: [{ originalName: 'a.tif' }] },
          ],
        },
      } as never,
      { profile: { ...coarse, occurrence: { sources: [{}] } } } as never,
      { configuration: null } as never
    );
    expect(configuration.studyArea).toEqual({ strategy: 'automatic' });
    expect(configuration.inputValidation).toEqual({
      coordinatePolicy: 'exclude-invalid',
      coveragePolicy: 'exclude-uncovered',
      minimumCoveragePercent: 80,
    });
    expect(configuration.background?.pointCount).toBeLessThan(2000);
    expect(configuration.background?.pointCount).toBeGreaterThanOrEqual(1000);
  });
});
