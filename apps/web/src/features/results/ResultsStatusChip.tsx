'use client';

import type { AnalysisStatus } from '@ecosuitability/contracts';
import { Badge } from '@ecosuitability/ui';

type ResultsStatusChipProps = {
  expiresAt: string | undefined;
  now: number;
  status: AnalysisStatus | undefined;
};

export const expiryLabel = (expiresAt: string, now: number): string => {
  const hours = Math.ceil((new Date(expiresAt).getTime() - now) / 3_600_000);

  if (hours <= 0) {
    return 'expired';
  }

  if (hours > 72) {
    return `expires in ${Math.ceil(hours / 24)} d`;
  }

  return hours === 1 ? 'expires within an hour' : `expires in ${hours} h`;
};

export const ResultsStatusChip: React.FC<ResultsStatusChipProps> = ({ expiresAt, now, status }) => {
  if (!status) {
    return null;
  }

  const succeeded = status === 'succeeded';

  return (
    <Badge dot variant={succeeded ? 'success' : status === 'expired' ? 'error' : 'neutral'}>
      {succeeded ? 'Complete' : status}
      {expiresAt && status !== 'expired' ? ` · ${expiryLabel(expiresAt, now)}` : ''}
    </Badge>
  );
};
