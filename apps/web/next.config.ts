import type { NextConfig } from 'next';
import { PHASE_DEVELOPMENT_SERVER } from 'next/constants';
import { clientEnvironment } from './src/env';

const nextConfig: NextConfig = {
  output: process.env.VERCEL === '1' ? undefined : 'standalone',
  productionBrowserSourceMaps: false,
  env: clientEnvironment,
};

// The contract suite runs without Clerk. Production builds never use this alias.
const contractConfig: NextConfig = {
  ...nextConfig,
  turbopack: {
    resolveAlias: {
      '@clerk/nextjs': './e2e/support/clerk-client-stub.tsx',
      '@clerk/nextjs/server': './e2e/support/clerk-server-stub.ts',
    },
  },
};

const config = (phase: string): NextConfig =>
  phase === PHASE_DEVELOPMENT_SERVER && process.env.E2E_CLERK_STUB === '1'
    ? contractConfig
    : nextConfig;

export default config;
