import { defineConfig, devices } from '@playwright/test';

const stubbed = process.env.E2E_CLERK_STUB === '1';

const port = Number(process.env.E2E_WEB_PORT ?? 3000);

const webUrl = `http://127.0.0.1:${port}`;

const required = [
  'NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY',
  'CLERK_SECRET_KEY',
  'E2E_CLERK_USER_EMAIL',
  'E2E_CLERK_USER_PASSWORD',
] as const;

for (const name of stubbed ? [] : required) {
  if (!process.env[name]) {
    throw new Error(`${name} is required for the authenticated contract suite.`);
  }
}

export default defineConfig({
  testDir: './e2e',
  testMatch: ['**/contract.spec.ts', '**/upload-hashing.spec.ts'],
  globalSetup: stubbed ? undefined : './e2e/support/clerk-global-setup.ts',
  // The specs share one stateful contract API, so they run one at a time.
  workers: 1,
  timeout: 90_000,
  expect: { timeout: 15_000 },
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
      command: `API_INTERNAL_URL=http://127.0.0.1:4010 NEXT_PUBLIC_API_URL=http://127.0.0.1:4010 pnpm dev --hostname 127.0.0.1 --port ${port}`,
      url: webUrl,
      reuseExistingServer: false,
      timeout: 120_000,
    },
  ],
});
