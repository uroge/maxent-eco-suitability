import { describe, expect, it } from 'vitest';
import { csvOccurrencePoints } from './occurrence-points';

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
