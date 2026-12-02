// @vitest-environment node
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { fromArrayBuffer } from 'geotiff';
import { describe, expect, it } from 'vitest';
import { subsetGeoTiff, type GeographicBounds } from './tiff-subset';

const fixture = (name: string): Blob =>
  new Blob([readFileSync(fileURLToPath(new URL(`./fixtures/${name}`, import.meta.url)))]);

// Rows 15 to 23 of the 40-row fixtures, which cover 40 to 50 degrees north in strips of four rows.
const area: GeographicBounds = [6, 44.2, 10, 46.1];

// geotiff.js names tags by type; the tests read them by name.
const tag = (image: { fileDirectory: unknown }, name: string): unknown =>
  (image.fileDirectory as { getValue(tagName: string): unknown }).getValue(name);

// geotiff.js decodes independently of the subsetting code.
const decode = async (blob: Blob) => {
  const tiff = await fromArrayBuffer(await blob.arrayBuffer());
  const image = await tiff.getImage();
  const [values] = (await image.readRasters()) as unknown as [ArrayLike<number>];
  return { tiff, image, values: Array.from(values) };
};

const stripFixtures = [
  'lzw-predictor-little.tif',
  'lzw-predictor-big.tif',
  'deflate-float-big.tif',
  'deflate-float-little.tif',
  'uncompressed-big.tif',
  'uncompressed-little.tif',
  'with-overviews.tif',
  'unknown-datum.tif',
];

describe('subsetGeoTiff', () => {
  it.each(stripFixtures)('copies the intersecting strips of %s cell for cell', async (name) => {
    const original = fixture(name);
    const result = await subsetGeoTiff(original, area);
    if (result.status !== 'subset') {
      throw new Error(`Expected a subset, got ${result.reason}.`);
    }

    const source = await decode(original);
    const subset = await decode(result.blob);
    const { row, rows, width } = result.window;
    expect(row).toBe(12);
    expect(rows).toBe(12);
    expect(subset.image.getWidth()).toBe(width);
    expect(subset.image.getHeight()).toBe(rows);
    expect(subset.values).toEqual(source.values.slice(row * width, (row + rows) * width));
    expect(subset.image.getGeoKeys()).toEqual(source.image.getGeoKeys());
    expect(subset.image.getGDALNoData()).toBe(source.image.getGDALNoData());
    for (const name of ['Compression', 'Predictor', 'SampleFormat', 'BitsPerSample']) {
      expect(tag(subset.image, name)).toEqual(tag(source.image, name));
    }
    expect(subset.image.getBoundingBox()).toEqual([5, 44, 21, 47]);
    expect(result.bounds).toEqual([5, 44, 21, 47]);
    expect(result.originalBounds).toEqual([5, 40, 21, 50]);
    expect(await subset.tiff.getImageCount()).toBe(1);
  });

  it('keeps metadata but drops statistics of the whole original', async () => {
    const result = await subsetGeoTiff(fixture('lzw-predictor-little.tif'), area);
    if (result.status !== 'subset') {
      throw new Error('Expected a subset.');
    }
    const { image } = await decode(result.blob);
    const metadata = String(tag(image, 'GDAL_METADATA'));
    expect(metadata).toContain('UNITS_NOTE');
    expect(metadata).not.toContain('STATISTICS_');
  });

  it('produces the same bytes for the same selection', async () => {
    const file = fixture('lzw-predictor-big.tif');
    const [first, second] = await Promise.all([
      subsetGeoTiff(file, area),
      subsetGeoTiff(file, area),
    ]);
    if (first.status !== 'subset' || second.status !== 'subset') {
      throw new Error('Expected subsets.');
    }
    expect(Buffer.from(await first.blob.arrayBuffer())).toEqual(
      Buffer.from(await second.blob.arrayBuffer())
    );
  });

  it.each([
    ['single-strip.tif', area, 'single-strip'],
    ['tiled.tif', area, 'tiled'],
    ['bigtiff.tif', area, 'bigtiff'],
    ['projected.tif', area, 'unplaceable'],
    ['uncompressed-little.tif', [0, 30, 30, 60], 'whole-area'],
    ['uncompressed-little.tif', [100, 44, 110, 46], 'no-overlap'],
    ['uncompressed-little.tif', [6, 41, 10, 50], 'small-saving'],
  ] as const)('uploads the original %s when the reason is %s', async (name, bounds, reason) => {
    await expect(subsetGeoTiff(fixture(name), bounds)).resolves.toMatchObject({
      status: 'original',
      reason,
    });
  });

  it('treats damaged or foreign files as originals', async () => {
    const bytes = new Uint8Array(await fixture('lzw-predictor-little.tif').arrayBuffer());
    const truncated = new Blob([bytes.slice(0, 200)]);
    const badCount = bytes.slice();
    const directory = new DataView(badCount.buffer).getUint32(4, true);
    new DataView(badCount.buffer).setUint16(directory, 0, true);
    const loop = bytes.slice();
    const loopView = new DataView(loop.buffer);
    loopView.setUint32(directory + 2 + loopView.getUint16(directory, true) * 12, directory, true);

    await expect(subsetGeoTiff(truncated, area)).resolves.toMatchObject({ reason: 'malformed' });
    await expect(subsetGeoTiff(new Blob([badCount]), area)).resolves.toMatchObject({
      reason: 'malformed',
    });
    await expect(
      subsetGeoTiff(new Blob(['longitude,latitude\n1,2\n']), area)
    ).resolves.toMatchObject({ reason: 'not-tiff' });
    await expect(subsetGeoTiff(new Blob([loop]), area)).resolves.toMatchObject({
      status: 'original',
    });
  });
});
