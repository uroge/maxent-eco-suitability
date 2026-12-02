import type { ReactNode } from 'react';
import { AnalysisIdChip } from '../analysis/AnalysisIdChip';
import { AnalysisName } from '../analysis/AnalysisName';
import { SetupStepper, type SetupStep } from './SetupStepper';

type SetupShellProps = {
  analysisId: string;
  current: SetupStep;
  title: string;
  description: string;
  children: ReactNode;
};

export const SetupShell: React.FC<SetupShellProps> = ({
  analysisId,
  children,
  current,
  description,
  title,
}) => (
  <main className="flex h-full min-h-0 flex-col overflow-hidden bg-background">
    <div className="shrink-0 border-b border-border bg-surface">
      <div className="mx-auto flex max-w-6xl flex-col gap-4 px-5 py-4 sm:px-8">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <AnalysisName analysisId={analysisId} />
          <AnalysisIdChip analysisId={analysisId} />
        </div>
        <SetupStepper analysisId={analysisId} current={current} />
      </div>
    </div>
    <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
      <div className="mx-auto max-w-6xl px-5 py-8 sm:px-8 sm:py-10">
        <h1 className="font-serif text-heading-2 font-normal sm:text-heading-1">{title}</h1>
        <p className="mt-3 max-w-3xl text-body text-muted-foreground">{description}</p>
        <div className="mt-8">{children}</div>
      </div>
    </div>
  </main>
);
