import Link from 'next/link';
import { Button } from '@ecosuitability/ui';
import { StatePanel } from '@/components/StatePanel';

export const AnalysisUnavailable: React.FC = () => (
  <StatePanel
    actions={
      <Button asChild>
        <Link href="/analyses/new">Start a new analysis</Link>
      </Button>
    }
    description="It may be missing, have expired, or belong to another account. For privacy, those cases look the same. Results are kept for 48 hours."
    eyebrow="Analysis unavailable"
    title="This analysis is no longer available"
  />
);
