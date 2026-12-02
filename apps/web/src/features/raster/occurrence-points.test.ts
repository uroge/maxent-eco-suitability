import { describe, expect, it } from 'vitest';
import {
  csvOccurrencePoints,
  geojsonOccurrencePoints,
  occurrencePoints,
  shapefileOccurrencePoints,
} from './occurrence-points';

const csv = (text: string) => new Blob([text]);

describe('csvOccurrencePoints', () => {
  it('reads the longitude and latitude columns that the profile would choose', async () => {
    await expect(
      csvOccurrencePoints(
        csv('Species,Latitude,Longitude\natratus,47.2,10.15\natratus,46.7,13.75\n')
      )
    ).resolves.toEqual([
      [10.15, 47.2],
      [13.75, 46.7],
    ]);
    await expect(csvOccurrencePoints(csv('﻿"lon";"lat"\r\n"1,5";2\r\n3;4'))).resolves.toEqual([
      [3, 4],
    ]);
    await expect(
      csvOccurrencePoints(csv('x\ty\tnote\n1\t2\t"a, ""quoted"" note"\n'))
    ).resolves.toEqual([[1, 2]]);
  });

  it('skips invalid coordinates', async () => {
    await expect(
      csvOccurrencePoints(csv('lng,lat\n200,10\n10,95\n,5\nabc,1\n7,8\n'))
    ).resolves.toEqual([[7, 8]]);
  });

  it('gives up when the columns are missing or ambiguous', async () => {
    await expect(csvOccurrencePoints(csv('longitude,lon,lat\n1,1,1\n'))).resolves.toBeNull();
    await expect(csvOccurrencePoints(csv('east,north\n1,2\n'))).resolves.toBeNull();
    await expect(csvOccurrencePoints(csv('just one column\n1\n'))).resolves.toBeNull();
    await expect(csvOccurrencePoints(csv('lon,lat\nnot,numbers\n'))).resolves.toBeNull();
  });

  it('reads no more rows than the profile does', async () => {
    const rows = Array.from({ length: 800 }, (_, index) => `${index / 10},1`).join('\n');
    const points = await csvOccurrencePoints(csv(`lon,lat\n${rows}\n`));
    expect(points).toHaveLength(501);
  });
});

const geojson = (value: unknown) => new Blob([JSON.stringify(value)]);

const point = (longitude: number, latitude: number) => ({
  type: 'Feature',
  geometry: { type: 'Point', coordinates: [longitude, latitude] },
  properties: {},
});

describe('geojsonOccurrencePoints', () => {
  it('reads points and multipoints in longitude and latitude', async () => {
    await expect(
      geojsonOccurrencePoints(
        geojson({
          type: 'FeatureCollection',
          crs: { type: 'name', properties: { name: 'urn:ogc:def:crs:OGC:1.3:CRS84' } },
          features: [
            point(10, 46),
            {
              type: 'Feature',
              geometry: {
                type: 'MultiPoint',
                coordinates: [
                  [11, 47],
                  [500, 1],
                ],
              },
            },
            { type: 'Feature', geometry: null },
          ],
        })
      )
    ).resolves.toEqual([
      [10, 46],
      [11, 47],
    ]);
    await expect(geojsonOccurrencePoints(geojson(point(1, 2)))).resolves.toEqual([[1, 2]]);
  });

  it('gives up on other CRSs, geometries, damaged or large files', async () => {
    await expect(
      geojsonOccurrencePoints(
        geojson({
          type: 'FeatureCollection',
          crs: { type: 'name', properties: { name: 'urn:ogc:def:crs:EPSG::3035' } },
          features: [point(10, 46)],
        })
      )
    ).resolves.toBeNull();
    await expect(
      geojsonOccurrencePoints(
        geojson({
          type: 'FeatureCollection',
          features: [
            {
              type: 'Feature',
              geometry: {
                type: 'LineString',
                coordinates: [
                  [0, 0],
                  [1, 1],
                ],
              },
            },
          ],
        })
      )
    ).resolves.toBeNull();
    await expect(geojsonOccurrencePoints(new Blob(['{"type":']))).resolves.toBeNull();
    await expect(
      geojsonOccurrencePoints({ size: 21 * 1024 * 1024, text: async () => '' } as unknown as Blob)
    ).resolves.toBeNull();
  });
});

// The 100-byte header of a point Shapefile with the given extent.
const shapefileHeader = (bounds: [number, number, number, number], shapeType = 1) => {
  const header = new DataView(new ArrayBuffer(100));
  header.setInt32(0, 9994, false);
  header.setInt32(28, 1000, true);
  header.setInt32(32, shapeType, true);
  bounds.forEach((value, index) => header.setFloat64(36 + index * 8, value, true));
  return new Blob([header.buffer]);
};

const wgs84 = new Blob([
  'GEOGCS["GCS_WGS_1984",DATUM["D_WGS_1984",SPHEROID["WGS_1984",6378137.0,298.257223563]],PRIMEM["Greenwich",0.0],UNIT["Degree",0.0174532925199433]]',
]);

describe('shapefileOccurrencePoints', () => {
  it('uses the corners of the extent in its header', async () => {
    await expect(
      shapefileOccurrencePoints(shapefileHeader([6, 45, 14, 47]), wgs84)
    ).resolves.toEqual([
      [6, 45],
      [6, 47],
      [14, 45],
      [14, 47],
    ]);
  });

  it('gives up without a WGS 84 projection or with other shapes', async () => {
    const projected = new Blob(['PROJCS["ETRS89 / LAEA Europe",GEOGCS["ETRS89"]]']);
    await expect(
      shapefileOccurrencePoints(shapefileHeader([6, 45, 14, 47]), undefined)
    ).resolves.toBeNull();
    await expect(
      shapefileOccurrencePoints(shapefileHeader([6, 45, 14, 47]), projected)
    ).resolves.toBeNull();
    await expect(
      shapefileOccurrencePoints(shapefileHeader([6, 45, 14, 47], 5), wgs84)
    ).resolves.toBeNull();
    await expect(
      shapefileOccurrencePoints(shapefileHeader([4e6, 2e6, 5e6, 3e6]), wgs84)
    ).resolves.toBeNull();
  });
});

describe('occurrencePoints', () => {
  it('reads each supported format and nothing else', async () => {
    const csvFile = new File(['lon,lat\n1,2\n'], 'points.csv');
    await expect(occurrencePoints('csv', [csvFile])).resolves.toEqual([[1, 2]]);
    await expect(
      occurrencePoints('shapefile', [
        new File([shapefileHeader([1, 2, 3, 4])], 'points.shp'),
        new File([wgs84], 'points.prj'),
      ])
    ).resolves.toHaveLength(4);
    await expect(occurrencePoints('xlsx', [csvFile])).resolves.toBeNull();
  });
});
