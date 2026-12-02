import { Card, InlinePulse } from '@ecosuitability/ui';
import { Check, Circle } from 'lucide-react';
import type { ReactNode } from 'react';

export type ReadinessCheck = {
  done: boolean;
  label: string;
  // Shown under the action while this check is the first one not done.
  blockedReason: string;
};

type SetupRailProps = {
  action: (blocked: boolean) => ReactNode;
  busyLabel?: string;
  checks: readonly ReadinessCheck[];
  readyNote: string;
  title: string;
};

export const SetupRail: React.FC<SetupRailProps> = ({
  action,
  busyLabel,
  checks,
  readyNote,
  title,
}) => {
  const blocker = checks.find((check) => !check.done);

  return (
    <Card className="flex flex-col gap-4 p-5">
      <h2 className="text-sm font-semibold">{title}</h2>
      <ul className="flex flex-col gap-2.5 text-sm">
        {checks.map(({ done, label }) => (
          <li className="flex items-center gap-2.5" key={label}>
            {done ? (
              <Check aria-hidden="true" className="text-success" size={17} strokeWidth={2.4} />
            ) : (
              <Circle aria-hidden="true" className="text-muted-foreground" size={17} />
            )}
            <span className={done ? 'text-foreground' : 'text-muted-foreground'}>{label}</span>
            <span className="sr-only">{done ? '(done)' : '(to do)'}</span>
          </li>
        ))}
      </ul>
      {action(Boolean(blocker))}
      {busyLabel ? (
        <p
          aria-live="polite"
          className="flex items-center justify-center gap-2 text-xs text-muted-foreground"
        >
          <InlinePulse className="size-3.5 text-primary" />
          {busyLabel}
        </p>
      ) : (
        <p className="text-center text-xs leading-5 text-muted-foreground">
          {blocker?.blockedReason ?? readyNote}
        </p>
      )}
    </Card>
  );
};
