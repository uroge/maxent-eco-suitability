import { Button } from '@ecosuitability/ui';
import { ArrowRight } from 'lucide-react';
import { SetupRail } from './SetupRail';

export type DataReadiness = {
  hasOccurrence: boolean;
  hasPredictor: boolean;
  hasUnresolvedTasks: boolean;
};

type DataReadinessRailProps = DataReadiness & {
  busyLabel: string | undefined;
  loading: boolean;
  onContinue: () => void;
  selectedFileCount: number;
};

export const DataReadinessRail: React.FC<DataReadinessRailProps> = ({
  busyLabel,
  hasOccurrence,
  hasPredictor,
  hasUnresolvedTasks,
  loading,
  onContinue,
  selectedFileCount,
}) => (
  <SetupRail
    action={(blocked) => (
      <Button disabled={blocked} loading={loading} onClick={onContinue} size="lg">
        {selectedFileCount > 0 ? 'Upload and continue to Validation' : 'Continue to Validation'}
        {loading ? null : <ArrowRight aria-hidden="true" size={16} />}
      </Button>
    )}
    busyLabel={busyLabel}
    checks={[
      {
        blockedReason: 'Resume or discard the uploads above to continue.',
        done: !hasUnresolvedTasks,
        label: 'No interrupted uploads',
      },
      {
        blockedReason: 'Add an occurrence dataset to continue.',
        done: hasOccurrence,
        label: 'Occurrence records added',
      },
      {
        blockedReason: 'Add at least one environmental predictor to continue.',
        done: hasPredictor,
        label: 'At least one predictor added',
      },
    ]}
    readyNote="Continuing starts profiling; Validation shows detected metadata and any issues."
    title="Ready to validate"
  />
);
