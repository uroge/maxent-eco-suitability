'use client';

import { useEffect, useState } from 'react';
import { createRasterWorker } from '../raster/raster-worker-client';
import { maxPreviewBytes, type RasterPreview } from '../raster/raster-worker-protocol';

const moduleLoadMilliseconds = 30_000;

const decodeMilliseconds = 5_000;

type GeoTiffPreviewProps = { file: File };

export const GeoTiffPreview: React.FC<GeoTiffPreviewProps> = ({ file }) => {
  const [result, setResult] = useState<RasterPreview | null | undefined>(undefined);
  const tooLarge = file.size > maxPreviewBytes;
  useEffect(() => {
    if (tooLarge) {
      return;
    }
    let active = true;
    let worker: ReturnType<typeof createRasterWorker> | undefined;
    let timer: number | undefined;
    function limit(milliseconds: number) {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        worker?.close();
        setResult(null);
      }, milliseconds);
    }
    async function preview() {
      try {
        worker = createRasterWorker();
        limit(moduleLoadMilliseconds);
        await worker.request('load', {});
        if (!active) {
          return;
        }
        limit(decodeMilliseconds);
        const next = await worker.request('preview', { file });
        if (active) {
          setResult(next);
        }
      } catch {
        if (active) {
          setResult(null);
        }
      } finally {
        window.clearTimeout(timer);
        worker?.close();
      }
    }
    void preview();
    return () => {
      active = false;
      window.clearTimeout(timer);
      worker?.close();
    };
  }, [file, tooLarge]);

  if (tooLarge || result === null) {
    return <p role="status">Preview unavailable. You can still upload this file.</p>;
  }
  if (!result) {
    return <p role="status">Preparing local preview…</p>;
  }

  const coordinateFormat = new Intl.NumberFormat(undefined, { maximumFractionDigits: 6 });
  const valueFormat = new Intl.NumberFormat(undefined, { maximumSignificantDigits: 7 });
  return (
    <div className="grid gap-3 sm:grid-cols-[minmax(4rem,8rem)_1fr]">
      <canvas
        ref={(canvas) => {
          canvas
            ?.getContext('2d')
            ?.putImageData(
              new ImageData(result.pixels, result.thumbnailWidth, result.thumbnailHeight),
              0,
              0
            );
        }}
        width={result.thumbnailWidth}
        height={result.thumbnailHeight}
        className="w-full max-w-48 rounded border border-border bg-surface-subtle [image-rendering:pixelated]"
        role="img"
        aria-label={`Sampled raster thumbnail for ${file.name}`}
      />
      <dl className="space-y-2">
        <div>
          <dt className="font-semibold">Dimensions</dt>
          <dd>
            {result.width.toLocaleString()} × {result.height.toLocaleString()} cells
          </dd>
        </div>
        <div>
          <dt className="font-semibold">
            Bounds · {result.epsg ? `EPSG:${result.epsg}` : 'File CRS'}
          </dt>
          <dd>
            {result.bounds.map((coordinate) => coordinateFormat.format(coordinate)).join(', ')}{' '}
            (west, south, east, north)
          </dd>
        </div>
        <div>
          <dt className="font-semibold">Sampled value range</dt>
          <dd>
            {result.range
              ? result.range.map((value) => valueFormat.format(value)).join(' to ')
              : 'No valid sampled values'}
          </dd>
        </div>
      </dl>
    </div>
  );
};
