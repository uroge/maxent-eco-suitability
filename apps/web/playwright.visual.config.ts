import { defineConfig, devices } from '@playwright/test';

// The visual and accessibility sweep runs against the stubbed contract API on a developer
// machine. Screenshot baselines are rendered on macOS, so CI does not run this suite.
const port = Number(process.env.E2E_WEB_PORT ?? 3000);

const webUrl = `http://127.0.0.1:${port}`;

export default defineConfig({
  testDir: './e2e',
  testMatch: ['**/visual.spec.ts'],
  snapshotPathTemplate: '{testDir}/__screenshots__/{arg}{ext}',
  workers: 1,
  timeout: 600_000,
  expect: {
    timeout: 15_000,
    toHaveScreenshot: { animations: 'disabled', caret: 'hide', maxDiffPixelRatio: 0.01 },
  },
  use: {
    baseURL: webUrl,
    ...devices['Desktop Chrome'],
    trace: 'retain-on-failure',
  },
  webServer: [
    {
      command: 'node e2e/support/contract-api.mjs',
      url: 'http://127.0.0.1:4010/health',
      reuseExistingServer: false,
    },
    {
      command: `E2E_CLERK_STUB=1 API_INTERNAL_URL=http://127.0.0.1:4010 NEXT_PUBLIC_API_URL=http://127.0.0.1:4010 pnpm dev --hostname 127.0.0.1 --port ${port}`,
      url: webUrl,
      reuseExistingServer: false,
      timeout: 120_000,
    },
  ],
});
