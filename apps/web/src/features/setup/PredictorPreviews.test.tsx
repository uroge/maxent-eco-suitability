import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { PredictorPreviews } from './PredictorPreviews';

const { request, close } = vi.hoisted(() => ({ request: vi.fn(), close: vi.fn() }));

vi.mock('../raster/raster-worker-client', () => ({
  createRasterWorker: () => ({ request, close }),
}));

describe('predictor previews', () => {
  afterEach(cleanup);

  it('decodes a file only on request and keeps unsupported files available to upload', async () => {
    request.mockResolvedValueOnce(null);
    const tiff = new File(['unsupported data'], 'predictor.TIFF');
    const zip = new File(['archive data'], 'predictor.zip');
    render(<PredictorPreviews files={[tiff, zip]} />);
    expect(screen.queryByRole('button', { name: 'Preview predictor.zip' })).toBeNull();
    expect(request).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Preview predictor.TIFF' }));
    expect(request).toHaveBeenCalledWith('preview', { file: tiff });
    expect(
      await screen.findByText('Preview unavailable. You can still upload this file.')
    ).toBeTruthy();
  });

  it('cancels a pending preview when the selected file is replaced', () => {
    close.mockClear();
    request.mockReturnValueOnce(new Promise(() => undefined));
    const file = new File(['old contents'], 'predictor.tif');
    const replacement = new File(['new contents'], file.name, { lastModified: file.lastModified });
    const { rerender } = render(<PredictorPreviews files={[file]} />);
    fireEvent.click(screen.getByRole('button', { name: 'Preview predictor.tif' }));
    expect(screen.getByRole('status').textContent).toContain('Preparing');
    rerender(<PredictorPreviews files={[replacement]} />);
    expect(close).toHaveBeenCalledOnce();
    expect(screen.queryByRole('status')).toBeNull();
  });
});
