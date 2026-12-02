import { act, renderHook, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { useUploadPreparation } from './useUploadPreparation';

const { preparePredictorUploads } = vi.hoisted(() => ({
  preparePredictorUploads: vi.fn(async (_occurrence: unknown, predictors: File[]) =>
    predictors.map((file) => ({ original: file, file }))
  ),
}));

vi.mock('../raster/prepare-predictor-uploads', () => ({ preparePredictorUploads }));

describe('useUploadPreparation', () => {
  it('prepares a selection once and reuses it when the upload starts', async () => {
    const occurrences = [new File(['lon,lat\n1,2\n'], 'points.csv')];
    const predictors = [new File(['x'], 'bio1.tif')];
    const { result, rerender } = renderHook(
      ({ files }) => useUploadPreparation('csv', occurrences, files),
      { initialProps: { files: [] as File[] } }
    );
    expect(result.current.preparation.status).toBe('idle');

    rerender({ files: predictors });
    expect(result.current.preparation.status).toBe('preparing');
    await waitFor(() => expect(result.current.preparation.status).toBe('ready'));
    expect(result.current.preparation.predictors).toEqual([
      { original: predictors[0], file: predictors[0] },
    ]);

    await act(async () => {
      await result.current.prepared();
    });
    expect(preparePredictorUploads).toHaveBeenCalledTimes(1);
    expect(preparePredictorUploads).toHaveBeenCalledWith(
      { format: 'csv', files: occurrences },
      predictors
    );

    rerender({ files: [] });
    expect(result.current.preparation.status).toBe('idle');
  });
});
