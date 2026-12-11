import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: './e2e',
  testIgnore: ['**/contract.spec.ts', '**/upload-hashing.spec.ts', '**/visual.spec.ts'],
  // next dev serves client chunks only to its own host, so tests use localhost too.
  use: { baseURL: 'http://localhost:3000', ...devices['Desktop Chrome'] },
  webServer: {
    command: 'pnpm dev',
    url: 'http://localhost:3000',
    reuseExistingServer: !process.env.CI,
  },
});
