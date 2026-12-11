'use client';

import Link from 'next/link';
import { Button } from '@ecosuitability/ui';
import { AppHeaderLayout } from '@/components/AppHeaderLayout';
import { StatePanel } from '@/components/StatePanel';

type AnalysisErrorPageProps = {
  reset: () => void;
};

export default function AnalysisErrorPage({ reset }: AnalysisErrorPageProps) {
  return (
    <AppHeaderLayout>
      <main className="h-full overflow-y-auto">
        <StatePanel
          actions={
            <>
              <Button onClick={reset}>Try again</Button>
              <Button asChild variant="secondary">
                <Link href="/analyses/new">Start a new analysis</Link>
              </Button>
            </>
          }
          description="The analysis service didn’t respond. This is a temporary failure; it says nothing about whether the analysis still exists."
          eyebrow="Service unavailable"
          title="We couldn’t load this analysis"
        />
      </main>
    </AppHeaderLayout>
  );
}
