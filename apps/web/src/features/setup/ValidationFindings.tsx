import type { AnalysisInputProfile } from '@ecosuitability/contracts';
import { Badge, Card } from '@ecosuitability/ui';
import { CircleCheck } from 'lucide-react';

type ProfileCheck = AnalysisInputProfile['checks'][number];

type ValidationFindingsProps = {
  checks: readonly ProfileCheck[];
  status: AnalysisInputProfile['status'];
};

const presentation = {
  blocked: { label: 'Needs a choice', order: 0, variant: 'error' },
  warning: { label: 'Warning', order: 1, variant: 'warning' },
  running: { label: 'Running', order: 2, variant: 'information' },
  pending: { label: 'Pending', order: 3, variant: 'neutral' },
  passed: { label: 'Passed', order: 4, variant: 'success' },
} as const satisfies Record<
  ProfileCheck['status'],
  { label: string; order: number; variant: React.ComponentProps<typeof Badge>['variant'] }
>;

const profileStatusVariant = {
  queued: 'neutral',
  running: 'information',
  passed: 'success',
  blocked: 'warning',
  failed: 'error',
} as const satisfies Record<
  AnalysisInputProfile['status'],
  React.ComponentProps<typeof Badge>['variant']
>;

type PassedChecksProps = {
  checks: readonly ProfileCheck[];
};

const PassedChecks: React.FC<PassedChecksProps> = ({ checks }) => (
  <ul className="flex flex-col gap-2">
    {checks.map((check) => (
      <li className="flex gap-2 text-sm" key={check.id}>
        <CircleCheck aria-hidden="true" className="mt-0.5 shrink-0 text-success" size={16} />
        <span>
          <span className="font-medium">{check.label}</span>
          <span className="text-muted-foreground"> — {check.message}</span>
        </span>
      </li>
    ))}
  </ul>
);

export const ValidationFindings: React.FC<ValidationFindingsProps> = ({ checks, status }) => {
  const issues = checks
    .filter((check) => check.status !== 'passed')
    .sort((left, right) => presentation[left.status].order - presentation[right.status].order);
  const passed = checks.filter((check) => check.status === 'passed');

  return (
    <Card className="overflow-hidden">
      <div className="flex items-center justify-between gap-3 border-b border-border px-6 py-4">
        <h2 className="text-heading-3">Input checks</h2>
        <Badge className="capitalize" dot variant={profileStatusVariant[status]}>
          {status}
        </Badge>
      </div>
      {issues.length > 0 ? (
        <>
          <ul aria-label="Checks that need attention" className="divide-y divide-border">
            {issues.map((check) => (
              <li
                className="flex flex-col gap-2 px-6 py-4 sm:flex-row sm:items-start"
                key={check.id}
              >
                <Badge className="w-fit shrink-0" dot variant={presentation[check.status].variant}>
                  {presentation[check.status].label}
                </Badge>
                <div className="min-w-0">
                  <p className="text-sm font-semibold">{check.label}</p>
                  <p className="mt-0.5 text-sm text-muted-foreground">{check.message}</p>
                </div>
              </li>
            ))}
          </ul>
          {passed.length > 0 ? (
            <details className="border-t border-border px-6 py-2 text-sm">
              <summary className="flex min-h-11 cursor-pointer items-center gap-2 font-medium text-muted-foreground">
                <CircleCheck aria-hidden="true" className="text-success" size={16} />
                {passed.length === 1 ? '1 check passed' : `${passed.length} checks passed`}
              </summary>
              <div className="pb-3 pt-1">
                <PassedChecks checks={passed} />
              </div>
            </details>
          ) : null}
        </>
      ) : (
        <div className="flex flex-col gap-3 px-6 py-4">
          <p className="flex items-center gap-2 text-sm font-semibold text-success">
            <CircleCheck aria-hidden="true" size={17} />
            All checks passed
          </p>
          <PassedChecks checks={passed} />
        </div>
      )}
    </Card>
  );
};
