import AxeBuilder from '@axe-core/playwright';
import path from 'node:path';
import { expect, test, type Page } from '@playwright/test';

const axeTags = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'];

const analysisId = 'an_0123456789abcdef0123456789abcdef';

const screenshotStyle = path.join(__dirname, 'support', 'visual-screenshot.css');

// 44px, less half a pixel for subpixel layout.
const minimumTarget = 43.5;

const themes = ['light', 'dark'] as const;

const widths = [390, 768, 1440] as const;

type Theme = (typeof themes)[number];

const setTheme = async (page: Page, theme: Theme): Promise<void> => {
  await page.evaluate((value) => window.localStorage.setItem('app:appearance', value), theme);
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-theme', theme);
};

// Wait for data and fonts, then reset every scroll container so screenshots start at the top.
const settle = async (page: Page): Promise<void> => {
  await page.waitForLoadState('networkidle');
  await page.evaluate(async () => {
    await document.fonts.ready;
    window.scrollTo(0, 0);
    for (const element of document.querySelectorAll<HTMLElement>('*')) {
      if (element.scrollTop > 0) {
        element.scrollTop = 0;
      }
    }
  });
};

// Interactive controls that must offer a 44px target. Inline prose links are exempt (WCAG 2.5.8).
const undersizedTargets = (page: Page) =>
  page.evaluate((minimum) => {
    const selector = [
      'button',
      'input:not([type="hidden"]):not([type="checkbox"]):not([type="radio"]):not([type="range"])',
      'select',
      '[role="radio"]',
      '[role="tab"]',
      '[role="slider"]',
      'nav a',
    ].join(',');

    return [...document.querySelectorAll<HTMLElement>(selector)]
      .filter((element) => {
        const box = element.getBoundingClientRect();
        const style = window.getComputedStyle(element);
        // Visually hidden inputs (1px, clipped) are operated through their visible label.
        const hidden =
          box.width <= 1 ||
          style.visibility === 'hidden' ||
          element.closest('[aria-hidden="true"]') !== null;
        // Small marks such as checkboxes extend their target with an absolutely positioned ::after.
        const after = window.getComputedStyle(element, '::after');
        const extends_ = after.content !== 'none' && after.position === 'absolute';
        const growY = extends_ ? Math.max(0, -parseFloat(after.top) || 0) * 2 : 0;
        const growX = extends_ ? Math.max(0, -parseFloat(after.left) || 0) * 2 : 0;

        return !hidden && (box.height + growY < minimum || box.width + growX < minimum);
      })
      .map((element) => {
        const box = element.getBoundingClientRect();
        const name = element.getAttribute('aria-label') ?? element.textContent?.trim() ?? '';

        return `${element.tagName.toLowerCase()} "${name.slice(0, 40)}" ${Math.round(box.width)}×${Math.round(box.height)}`;
      });
  }, minimumTarget);

// Tab through the page and report focused elements that show no focus indicator.
const focusWithoutIndicator = async (page: Page, presses = 30): Promise<string[]> => {
  await page.locator('body').click({ position: { x: 1, y: 1 } });
  const missing: string[] = [];

  for (let index = 0; index < presses; index += 1) {
    await page.keyboard.press('Tab');
    const result = await page.evaluate(() => {
      const element = document.activeElement as HTMLElement | null;

      // The Next.js dev overlay is not part of the product.
      if (!element || element === document.body || element.tagName === 'NEXTJS-PORTAL') {
        return null;
      }

      const style = window.getComputedStyle(element);
      const visible =
        (style.outlineStyle !== 'none' && style.outlineWidth !== '0px') ||
        style.boxShadow !== 'none';
      const name = element.getAttribute('aria-label') ?? element.textContent?.trim() ?? '';

      return visible ? null : `${element.tagName.toLowerCase()} "${name.slice(0, 40)}"`;
    });

    if (result && !missing.includes(result)) {
      missing.push(result);
    }
  }

  return missing;
};

// Running animations that move or resize something.
const motionAnimations = (page: Page) =>
  page.evaluate(() =>
    document
      .getAnimations()
      // The reduced-motion stylesheet shortens transitions to 1ms, which is not motion.
      .filter(
        (animation) =>
          animation.playState === 'running' &&
          Number(animation.effect?.getComputedTiming().duration ?? 0) > 1
      )
      .flatMap((animation) => {
        const effect = animation.effect as KeyframeEffect | null;
        const properties = new Set(
          (effect?.getKeyframes() ?? []).flatMap((frame) =>
            Object.keys(frame).filter(
              (key) => !['offset', 'computedOffset', 'easing', 'composite'].includes(key)
            )
          )
        );
        // Colour and opacity fades are allowed; anything that moves or resizes is motion.
        const changed = [...properties].filter((property) =>
          /transform|translate|rotate|scale|^(top|left|right|bottom|inset|width|height)$|offset|backgroundPosition|strokeDash/.test(
            property
          )
        );
        const target = effect?.target as Element | null;

        return changed.length
          ? [
              `${target?.tagName.toLowerCase() ?? '?'}.${target?.getAttribute('class')?.split(' ')[0] ?? ''}: ${changed.join(', ')}`,
            ]
          : [];
      })
  );

const axeViolations = async (page: Page): Promise<string[]> => {
  const result = await new AxeBuilder({ page })
    .withTags(axeTags)
    .exclude('.maplibregl-canvas')
    .analyze();

  return result.violations.map(
    (violation) =>
      `${violation.id}: ${violation.nodes.map((node) => node.target.join(' ')).join(' | ')}`
  );
};

// Body clips horizontal overflow, so measure both the document and the body's content.
const overflowsHorizontally = (page: Page) =>
  page.evaluate(
    () =>
      document.documentElement.scrollWidth > window.innerWidth ||
      document.body.scrollWidth > window.innerWidth
  );

const audit = async (page: Page, name: string): Promise<void> => {
  for (const theme of themes) {
    await page.setViewportSize({ width: 1440, height: 900 });
    await setTheme(page, theme);
    // Checked straight after load so entrance animations are still running.
    expect
      .soft(await motionAnimations(page), `${name} (${theme}) reduced-motion animations`)
      .toEqual([]);
    await settle(page);

    for (const width of widths) {
      await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
      await settle(page);
      const label = `${name} (${theme}, ${width}px)`;
      expect.soft(await overflowsHorizontally(page), `${label} scrolls horizontally`).toBe(false);

      if (width !== 768) {
        expect.soft(await axeViolations(page), `${label} axe violations`).toEqual([]);
      }

      if (theme === 'light' && width !== 768) {
        expect.soft(await undersizedTargets(page), `${label} undersized targets`).toEqual([]);
        expect
          .soft(await focusWithoutIndicator(page), `${label} focus without indicator`)
          .toEqual([]);
        await settle(page);
      }

      await expect.soft(page).toHaveScreenshot(`${name}-${theme}-${width}.png`, {
        stylePath: screenshotStyle,
      });
    }
  }
};

test('holds the redesign together across screens, themes and widths', async ({ page }) => {
  // Expiry and relative-time labels are computed from the clock, so it is fixed.
  await page.clock.setFixedTime(new Date('2026-12-04T12:00:00Z'));
  // The whole sweep runs with reduced motion so every screen is checked for it.
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  await audit(page, 'landing');

  await page.goto('/sign-in');
  await audit(page, 'sign-in');

  await page.goto('/methodology');
  await audit(page, 'methodology');

  await page.goto('/this-page-does-not-exist');
  await audit(page, 'not-found');

  await page.goto('/analyses/new?example=1');
  await expect(page.getByRole('heading', { name: 'Check your data' })).toBeVisible();
  await audit(page, 'setup-validation');

  await page.goto(`/analyses/${analysisId}/setup/data`);
  await audit(page, 'setup-data');

  await page.goto(`/analyses/${analysisId}/setup/configuration`);
  await page.getByLabel('Species name').fill('Lynx lynx');
  await audit(page, 'setup-configuration');
  await page.getByLabel('Species name').fill('Lynx lynx');
  await page.getByRole('button', { name: 'Save and continue to Review' }).click();
  await expect(page.getByRole('heading', { name: 'Review and queue' })).toBeVisible();
  await audit(page, 'setup-review');

  // The run splash is transient, so it gets a single light-theme pass instead of baselines.
  await page.setViewportSize({ width: 1440, height: 900 });
  await setTheme(page, 'light');
  await page.getByRole('button', { name: 'Queue analysis' }).click();
  await expect(page.getByRole('list', { name: 'Run milestones' })).toBeVisible();
  expect.soft(await motionAnimations(page), 'run splash reduced-motion animations').toEqual([]);
  expect.soft(await axeViolations(page), 'run splash axe violations').toEqual([]);
  await expect(page).toHaveURL(`/analyses/${analysisId}`, { timeout: 30_000 });

  await audit(page, 'results-overview');
  await page.goto(`/analyses/${analysisId}/map`);
  await expect(page.getByRole('heading', { name: 'Map layers' })).toBeVisible();
  await audit(page, 'results-map');
  await page.goto(`/analyses/${analysisId}/diagnostics`);
  await audit(page, 'results-diagnostics');
  await page.goto(`/analyses/${analysisId}/downloads`);
  await audit(page, 'results-downloads');
});
