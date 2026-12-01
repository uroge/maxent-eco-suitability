import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { PredictorPreviews } from './PredictorPreviews';

const { request, close } = vi.hoisted(() => ({ request: vi.fn(), close: vi.fn() }));

vi.mock('../raster/raster-worker-client', () => ({
  createRasterWorker: () => ({ request, close }),
}));

describe('predictor previews', () => {
  afterEach(() => {
    cleanup();
    vi.useRealTimers();
    request.mockReset();
    close.mockReset();
  });

  it('decodes a file only on request and keeps unsupported files available to upload', async () => {
    request.mockResolvedValue(null);
    const tiff = new File(['unsupported data'], 'predictor.TIFF');
    const zip = new File(['archive data'], 'predictor.zip');
    render(<PredictorPreviews files={[tiff, zip]} />);
    expect(screen.queryByRole('button', { name: 'Preview predictor.zip' })).toBeNull();
    expect(request).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Preview predictor.TIFF' }));
    expect(
      await screen.findByText('Preview unavailable. You can still upload this file.')
    ).toBeTruthy();
    expect(request).toHaveBeenCalledWith('preview', { file: tiff });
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

  const unavailable = 'Preview unavailable. You can still upload this file.';

  function openPreview() {
    const file = new File(['data'], 'predictor.tif');
    render(<PredictorPreviews files={[file]} />);
    fireEvent.click(screen.getByRole('button', { name: 'Preview predictor.tif' }));
  }

  const advance = (milliseconds: number) => act(() => vi.advanceTimersByTimeAsync(milliseconds));

  it('does not count a slow module download against the decoding time', async () => {
    vi.useFakeTimers();
    let loaded: (value: null) => void = () => undefined;
    request.mockImplementation((operation: string) =>
      operation === 'load'
        ? new Promise((resolve) => {
            loaded = resolve;
          })
        : new Promise(() => undefined)
    );
    openPreview();
    await advance(12_000);
    expect(screen.queryByText(unavailable)).toBeNull();
    loaded(null);
    await advance(4_000);
    expect(screen.queryByText(unavailable)).toBeNull();
    await advance(1_000);
    expect(screen.getByText(unavailable)).toBeTruthy();
    expect(close).toHaveBeenCalled();
  });

  it('gives up on a module download that never finishes', async () => {
    vi.useFakeTimers();
    request.mockReturnValue(new Promise(() => undefined));
    openPreview();
    await advance(30_000);
    expect(screen.getByText(unavailable)).toBeTruthy();
    expect(close).toHaveBeenCalled();
    expect(request).not.toHaveBeenCalledWith('preview', expect.anything());
  });
});
