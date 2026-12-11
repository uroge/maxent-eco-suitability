import { auth } from '@clerk/nextjs/server';
import type { ReactNode } from 'react';
import { AnalysisProviders } from './AnalysisProviders';

export default async function AnalysesLayout({ children }: { children: ReactNode }) {
  await auth.protect();
  return (
    <AnalysisProviders>
      {/* Setup and run pages add the app header; results pages use their own bar. */}
      <div className="flex h-dvh min-h-0 flex-col overflow-hidden">{children}</div>
    </AnalysisProviders>
  );
}
