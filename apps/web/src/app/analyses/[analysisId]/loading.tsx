import { AppHeaderLayout } from '@/components/AppHeaderLayout';
import { AnalysisLoading } from '@/features/analysis/AnalysisLoading';

export default function AnalysisLoadingPage() {
  return (
    <AppHeaderLayout>
      <AnalysisLoading />
    </AppHeaderLayout>
  );
}
