import { randomBytes } from 'node:crypto';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, test } from '@playwright/test';

type LongTask = { start: number; duration: number };

// Records every main-thread task over 50 ms and when the first storage transfer starts. Files are
// hashed before any transfer, so tasks between the click and that moment belong to hashing.
const recordLongTasks = () => {
  const tasks: LongTask[] = [];
  Object.assign(window, { longTasks: tasks, firstTransferAt: Infinity });
  const send = XMLHttpRequest.prototype.send;
  XMLHttpRequest.prototype.send = function (...parameters) {
    const state = window as unknown as { firstTransferAt: number };
    state.firstTransferAt = Math.min(state.firstTransferAt, performance.now());
    return send.apply(this, parameters);
  };
  new PerformanceObserver((list) => {
    for (const entry of list.getEntries()) {
      tasks.push({ start: entry.startTime, duration: entry.duration });
    }
  }).observe({ type: 'longtask', buffered: true });
};

test('hashes a 200 MB predictor without blocking the page', async ({ page }) => {
  test.skip(process.env.E2E_CLERK_STUB !== '1', 'Runs against the stubbed contract API.');
  const directory = await mkdtemp(join(tmpdir(), 'upload-hashing-'));
  try {
    const predictor = join(directory, 'large-predictor.tif');
    const occurrences = join(directory, 'occurrences.csv');
    await writeFile(predictor, randomBytes(200 * 1024 * 1024));
    await writeFile(occurrences, 'longitude,latitude\n10.1,45.1\n10.2,45.2\n');
    await page.request.post('http://127.0.0.1:4010/reset');
    await page.addInitScript(recordLongTasks);
    await page.goto('/analyses/new');
    await expect(page.getByText('Choose predictor files')).toBeVisible();

    // Selections made before hydration are lost, so each one is confirmed on screen.
    await expect(async () => {
      await page.locator('input[type="file"][accept=".csv"]').setInputFiles(occurrences);
      await expect(page.getByText('occurrences.csv')).toBeVisible({ timeout: 1000 });
    }).toPass();
    await page.locator('input[type="file"][accept^=".tif"]').setInputFiles(predictor);
    // The file is not a real GeoTIFF, so the summary explains that it is uploaded whole.
    await expect(page.getByText(/could not be read as a GeoTIFF/)).toBeVisible();
    await page.waitForTimeout(1000);
    let stored = 0;
    page.on('response', (response) => {
      if (response.url().includes('/storage/') && response.request().method() === 'PUT') {
        stored += 1;
      }
    });
    await page.getByRole('button', { name: 'Upload and continue to Validation' }).click();
    // The click's own render is slow in development mode and is not part of hashing.
    const startedAt = (await page.evaluate(() => performance.now())) + 200;
    await expect.poll(() => stored, { timeout: 120_000 }).toBe(2);
    const tasks = await page.evaluate((after) => {
      const state = window as unknown as { longTasks: LongTask[]; firstTransferAt: number };
      return state.longTasks.filter(
        (task) => task.start >= after && task.start < state.firstTransferAt
      );
    }, startedAt);

    expect(tasks.filter((task) => task.duration > 50)).toEqual([]);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});
