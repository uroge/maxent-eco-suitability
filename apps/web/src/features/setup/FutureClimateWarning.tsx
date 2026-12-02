import { futureClimateWarning, looksLikeFutureClimate } from '@ecosuitability/contracts';
import { Alert } from '@ecosuitability/ui';

type FutureClimateWarningProps = { names: string[] };

export const FutureClimateWarning: React.FC<FutureClimateWarningProps> = ({ names }) => {
  const future = names.filter(looksLikeFutureClimate);
  if (!future.length) {
    return null;
  }
  const shown = future.length > 4 ? [...future.slice(0, 3), `${future.length - 3} more`] : future;
  return (
    <Alert className="mt-3" variant="warning">
      {futureClimateWarning(shown)}
    </Alert>
  );
};
