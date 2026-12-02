import { expect, test } from '@playwright/test';
import { clerk, setupClerkTestingToken } from '@clerk/testing/playwright';

const analysisId = 'an_0123456789abcdef0123456789abcdef';

test('completes the authenticated analysis workflow against the contract API', async ({ page }) => {
  if (process.env.E2E_CLERK_STUB !== '1') {
    await setupClerkTestingToken({ page });
    await page.goto('/sign-in');
    await clerk.signIn({
      page,
      signInParams: {
        strategy: 'password',
        identifier: process.env.E2E_CLERK_USER_EMAIL!,
        password: process.env.E2E_CLERK_USER_PASSWORD!,
      },
    });
  }

  await page.goto('/analyses/new?example=1');
  await expect(page.getByRole('heading', { name: 'Check your data' })).toBeVisible();
  await expect(page.getByText('Raster alignment')).toBeVisible();
  await expect(
    page.getByRole('img', { name: 'Occurrence and predictor spatial profile' })
  ).toBeVisible();
  await expect(page.getByText('100% of preview points')).toBeVisible();
  await page.getByRole('link', { name: 'Configure analysis' }).click();

  await page.getByLabel('Species name').fill('Lynx lynx');
  await page.getByRole('button', { name: 'Save and continue to Review' }).click();
  await expect(page.getByRole('heading', { name: 'Review and queue' })).toBeVisible();
  await expect(page.getByText('passed', { exact: true }).first()).toBeVisible();

  await page.getByRole('button', { name: 'Queue analysis' }).click();
  await expect(page.getByRole('list', { name: 'Run milestones' })).toBeVisible();
  await expect(page).toHaveURL(`/analyses/${analysisId}`, { timeout: 20_000 });

  await expect(page.getByRole('heading', { name: 'Lynx lynx' })).toBeVisible();
  await expect(page.getByText('Mean AUC')).toBeVisible();
  await expect(page.getByLabel('Suitability and occurrence map preview')).toBeVisible();
  // MapLibre's stylesheet overrides the container's position, which can collapse its height.
  await expect
    .poll(async () => (await page.locator('.maplibregl-map').boundingBox())?.height ?? 0)
    .toBeGreaterThan(200);
  await expect(page.getByText(/Worker failed to load/)).toHaveCount(0);
  await page.getByRole('link', { name: 'Explore map' }).click();
  await expect(page.getByRole('heading', { name: 'Map layers' })).toBeVisible();
  // The layers panel floats over the map's left edge, so inspect the map centre.
  await page.locator('.maplibregl-canvas').click();
  await expect(page.getByText('0.8200')).toBeVisible();
  await expect(page.getByText(/Worker failed to load/)).toHaveCount(0);

  await page.getByRole('button', { name: 'Explore threshold' }).click();
  const cutoff = page.getByRole('slider', { name: 'Exploratory suitability cutoff' });
  await expect(cutoff).toHaveAttribute('aria-valuenow', '0.53');
  await expect(page.getByText(/50% of valid cells meet the cutoff/)).toBeVisible();
  await cutoff.press('End');
  await expect(page.getByText(/Ground footprint: 0% of valid cells/)).toBeVisible();
  await page.getByRole('button', { name: 'Reset to published cutoff' }).click();
  await expect(cutoff).toHaveAttribute('aria-valuenow', '0.53');
  await page.getByRole('button', { name: 'Enter coordinates' }).click();
  await page
    .getByLabel('Longitude and latitude, one pair per line')
    .fill('18,44\n20,44\n20,46\n18,46');
  await page.getByRole('button', { name: 'Apply coordinates' }).click();
  await expect(page.getByText('Mean suitability')).toBeVisible();
  await expect(page.getByText('0.500', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Clear area' }).click();
  await expect(page.getByText('Mean suitability')).toHaveCount(0);

  await page.getByRole('link', { name: 'Diagnostics' }).click();
  await expect(page.getByText('Pooled held-out ROC')).toBeVisible();
  await page.getByRole('link', { name: 'responses' }).click();
  await expect(page.getByText(/Response curve · synthetic_elevation/)).toBeVisible();

  await page.getByRole('link', { name: 'Downloads' }).click();
  await expect(page.getByText('ecosuitability-results.zip')).toBeVisible();
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download all' }).click();
  await expect(download).resolves.toBeDefined();
});
