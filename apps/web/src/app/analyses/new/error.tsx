'use client';

import { Button } from '@ecosuitability/ui';
import { StatePanel } from '@/components/StatePanel';

type NewAnalysisErrorProps = {
  reset: () => void;
};

export default function NewAnalysisError({ reset }: NewAnalysisErrorProps) {
  return (
    <main className="h-full overflow-y-auto">
      <StatePanel
        actions={<Button onClick={reset}>Try again</Button>}
        description="The analysis service is temporarily unavailable. No analysis was queued, so nothing needs cleaning up."
        eyebrow="Service unavailable"
        title="We couldn’t create a draft"
      />
    </main>
  );
}
