import { expect, test } from '@playwright/test';

const expectInside = async (
  parent: import('@playwright/test').Locator,
  child: import('@playwright/test').Locator
): Promise<void> => {
  const parentBox = await parent.boundingBox();
  const childBox = await child.boundingBox();
  expect(parentBox).not.toBeNull();
  expect(childBox).not.toBeNull();
  expect(childBox!.x).toBeGreaterThanOrEqual(parentBox!.x);
  expect(childBox!.y).toBeGreaterThanOrEqual(parentBox!.y);
  expect(childBox!.x + childBox!.width).toBeLessThanOrEqual(parentBox!.x + parentBox!.width);
  expect(childBox!.y + childBox!.height).toBeLessThanOrEqual(parentBox!.y + parentBox!.height);
};

test('keeps landing actions readable in both themes', async ({ page }) => {
  for (const theme of ['light', 'dark']) {
    await page.addInitScript((selectedTheme) => {
      window.localStorage.setItem('app:appearance', selectedTheme);
    }, theme);
    await page.goto('/');

    for (const name of ['Start analysis', 'Try the example dataset']) {
      const action = page.getByRole('link', { name });
      await expect(action).toBeVisible();
      await action.hover();
      await action.focus();
      await expect(action).toBeFocused();

      // Transparent outline actions sit on the canopy panel, so measure against it.
      const ratio = await action.evaluate((element) => {
        const rgb = (value: string): number[] =>
          (value.match(/[\d.]+/g) ?? []).slice(0, 4).map(Number);
        const isTransparent = (value: string): boolean => (rgb(value)[3] ?? 1) === 0;
        let surface: Element | null = element;
        while (surface && isTransparent(window.getComputedStyle(surface).backgroundColor)) {
          surface = surface.parentElement;
        }
        const luminance = (value: string): number => {
          const [r = 0, g = 0, b = 0] = rgb(value).map((channel) => {
            const c = channel / 255;
            return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
          });
          return 0.2126 * r + 0.7152 * g + 0.0722 * b;
        };
        const foreground = luminance(window.getComputedStyle(element).color);
        const background = luminance(
          window.getComputedStyle(surface ?? document.body).backgroundColor
        );
        return (
          (Math.max(foreground, background) + 0.05) / (Math.min(foreground, background) + 0.05)
        );
      });
      expect(ratio).toBeGreaterThanOrEqual(4.5);
    }
  }
});

test('renders the branded authentication shell without horizontal clipping', async ({ page }) => {
  await page.goto('/analyses/new');
  await expect(page).toHaveURL(/\/sign-in/);
  await expect(
    page.getByRole('heading', { name: 'Every habitat map starts with a field record.' })
  ).toBeVisible();

  await page.setViewportSize({ height: 844, width: 390 });
  await expect(
    page.getByRole('heading', { name: 'Every habitat map starts with a field record.' })
  ).toBeHidden();
  await expect(page.getByRole('link', { name: 'EcoSuitability home' })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(
    true
  );

  await page.goto('/sign-up');
  await expect(page.getByRole('link', { name: 'EcoSuitability home' })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(
    true
  );
});

test('keeps the hero map and its floating cards inside the panel at every width', async ({
  page,
}) => {
  await page.goto('/');
  for (const theme of ['light', 'dark']) {
    await page.evaluate((selectedTheme) => {
      window.localStorage.setItem('app:appearance', selectedTheme);
    }, theme);
    for (const viewport of [
      { height: 900, width: 1440 },
      { height: 844, width: 390 },
    ]) {
      await page.setViewportSize(viewport);
      await page.reload();

      const map = page.getByRole('img', { name: /scientific atlas illustration/i });
      await expect(map).toBeVisible();
      for (const name of ['Example result', 'Habitat suitability legend']) {
        const card = page.getByRole('group', { name });
        await expect(card).toBeVisible();
        await expectInside(map, card);
      }

      if (viewport.width < 768) {
        const headingBox = await page.getByRole('heading', { level: 1 }).boundingBox();
        const mapBox = await map.boundingBox();
        expect(mapBox!.y).toBeGreaterThan(headingBox!.y + headingBox!.height);
      }
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)
      ).toBe(true);
    }
  }
});

test('switches and remembers the colour theme from the header', async ({ page }) => {
  await page.goto('/help');

  // Clicks made before hydration are lost, so each one is retried until it takes effect.
  await expect(async () => {
    await page.getByRole('radio', { name: 'Dark' }).click();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark', { timeout: 1000 });
  }).toPass();

  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await expect(page.getByRole('radio', { name: 'Dark' })).toHaveAttribute('aria-checked', 'true');
});

test('fits the header at phone width and moves navigation into a menu', async ({ page }) => {
  await page.setViewportSize({ height: 844, width: 390 });
  await page.goto('/help');

  await expect(page.getByRole('link', { name: 'New analysis' })).toBeVisible();
  await expect(async () => {
    await page.getByRole('button', { name: 'Open menu' }).click();
    await expect(page.getByRole('navigation', { name: 'Mobile navigation' })).toBeVisible({
      timeout: 1000,
    });
  }).toPass();
  await page.getByRole('radio', { name: 'Light' }).click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(
    true
  );
});
