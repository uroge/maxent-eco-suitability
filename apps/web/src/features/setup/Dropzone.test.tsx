import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Dropzone } from './Dropzone';

const file = (name: string) => new File(['x'], name);

describe('Dropzone', () => {
  afterEach(cleanup);

  it('accepts dropped files that match the accepted extensions', () => {
    const onFilesChange = vi.fn();
    render(
      <Dropzone
        accept=".tif,.tiff,.zip"
        files={[]}
        hint="Up to 2 GB each"
        label="Choose predictor files"
        multiple
        onFilesChange={onFilesChange}
      />
    );

    const zone = screen.getByText('Choose predictor files').closest('label')!;
    fireEvent.dragOver(zone, { dataTransfer: { files: [] } });
    expect(zone.getAttribute('data-state')).toBe('drag-over');

    fireEvent.drop(zone, { dataTransfer: { files: [file('bio1.tif')] } });
    expect(onFilesChange).toHaveBeenCalledWith([expect.objectContaining({ name: 'bio1.tif' })]);
    expect(zone.getAttribute('data-state')).toBe('idle');
  });

  it('rejects files of the wrong type and says why', () => {
    const onFilesChange = vi.fn();
    render(
      <Dropzone
        accept=".tif,.tiff,.zip"
        files={[]}
        hint="GeoTIFF or ZIP"
        label="Choose predictor files"
        multiple
        onFilesChange={onFilesChange}
      />
    );

    const zone = screen.getByText('Choose predictor files').closest('label')!;
    fireEvent.drop(zone, { dataTransfer: { files: [file('notes.docx')] } });

    expect(onFilesChange).not.toHaveBeenCalled();
    expect(screen.getByRole('alert').textContent).toContain('notes.docx');
  });

  it('keeps the valid files from a mixed drop', () => {
    const onFilesChange = vi.fn();
    render(
      <Dropzone
        accept=".shp,.shx,.dbf,.prj"
        files={[]}
        hint="Shapefile"
        label="Choose occurrence files"
        multiple
        onFilesChange={onFilesChange}
      />
    );

    const zone = screen.getByText('Choose occurrence files').closest('label')!;
    fireEvent.drop(zone, {
      dataTransfer: { files: [file('sites.shp'), file('sites.dbf'), file('sites.qix')] },
    });

    expect(onFilesChange).toHaveBeenCalledWith([
      expect.objectContaining({ name: 'sites.shp' }),
      expect.objectContaining({ name: 'sites.dbf' }),
    ]);
    expect(screen.getByRole('alert').textContent).toContain('sites.qix');
  });

  it('lists the selected files', () => {
    render(
      <Dropzone
        accept=".csv"
        files={[file('lynx.csv')]}
        hint="CSV"
        label="Choose occurrence file"
        onFilesChange={vi.fn()}
      />
    );

    expect(screen.getByText('lynx.csv')).toBeDefined();
  });
});
