'use client';

import type { AnalysisStage, AnalysisStatus } from '@ecosuitability/contracts';
import {
  Alert,
  AnimatedBrandMark,
  BrandMark,
  Button,
  ContourTexture,
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogTitle,
  DialogTrigger,
  cn,
} from '@ecosuitability/ui';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { ContourProgress } from './ContourProgress';
import { runMilestones, runStageCopy } from './run-stage';

type RunSplashProps = {
  attempt: number | null | undefined;
  cancelError: string | undefined;
  cancelling: boolean;
  elapsedSeconds: number;
  failureGuidance: 'data' | 'configuration';
  failureMessage: string | undefined;
  notice?: ReactNode;
  onCancel: () => void;
  percent: number;
  progressMessage: string | null | undefined;
  stage: AnalysisStage | undefined;
  status: AnalysisStatus | undefined;
};

const activeStatuses = new Set<AnalysisStatus>(['queued', 'running', 'cancelling']);

const formatElapsed = (seconds: number): string =>
  `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;

const headline = (status: AnalysisStatus | undefined, stage: AnalysisStage | undefined): string => {
  if (!status) {
    return 'Loading analysis state';
  }

  if (status === 'failed') {
    return 'The analysis could not finish';
  }

  if (status === 'cancelled') {
    return 'Analysis cancelled';
  }

  if (status === 'cancelling') {
    return 'Cancellation requested';
  }

  if (status === 'succeeded') {
    return 'Analysis complete';
  }

  return runStageCopy(stage).label;
};

const endedCopy = (
  status: 'failed' | 'cancelled',
  failureMessage: string | undefined,
  failureGuidance: RunSplashProps['failureGuidance']
): string => {
  if (status === 'cancelled') {
    return 'The run was stopped and is immutable. Temporary files are removed by lifecycle cleanup; recovery requires a new draft and re-upload.';
  }

  const focus =
    failureGuidance === 'data' ? 'uploaded files and source mapping' : 'model configuration';

  return `${failureMessage ?? 'Review the inputs and configuration before starting a new draft.'} This run cannot be edited. In a new draft, revisit the ${focus} before queueing again.`;
};

export const RunSplash: React.FC<RunSplashProps> = ({
  attempt,
  cancelError,
  cancelling,
  elapsedSeconds,
  failureGuidance,
  failureMessage,
  notice,
  onCancel,
  percent,
  progressMessage,
  stage,
  status,
}) => {
  const active = status ? activeStatuses.has(status) : false;
  const cancellable = status === 'queued' || status === 'running';
  const ended = status === 'failed' || status === 'cancelled' ? status : null;
  const milestone = runStageCopy(stage).milestone;

  return (
    <main className="relative flex h-full min-h-0 flex-col overflow-y-auto overscroll-contain bg-hero text-hero-foreground">
      <ContourTexture className="text-hero-foreground" drift={active} />
      {notice ? <div className="relative mx-auto w-full max-w-xl px-5 pt-6">{notice}</div> : null}
      <div className="relative mx-auto flex w-full max-w-xl flex-1 flex-col items-center justify-center gap-6 px-5 py-14 text-center">
        {active ? (
          <AnimatedBrandMark className="size-28 text-inverse-foreground" />
        ) : (
          <BrandMark className="size-20 text-inverse-foreground opacity-80" />
        )}
        <p className="font-mono text-xs uppercase tracking-[0.14em] text-inverse-muted">
          {status ?? 'loading'}
          {stage && stage !== status ? ` · ${stage}` : ''} · attempt {attempt ?? '—'}
        </p>
        <div aria-live="polite" className="flex flex-col gap-3">
          <h1 className="font-serif text-heading-2 font-normal sm:text-heading-1">
            {headline(status, stage)}
          </h1>
          {active && progressMessage ? (
            <p className="text-body text-inverse-muted">{progressMessage}</p>
          ) : null}
        </div>
        {ended ? (
          <p className="max-w-md text-body text-inverse-muted">
            {endedCopy(ended, failureMessage, failureGuidance)}
          </p>
        ) : null}
        {active ? (
          <>
            <ContourProgress label="Analysis progress" value={percent} />
            <ol
              aria-label="Run milestones"
              className="flex flex-wrap justify-center gap-x-6 gap-y-2"
            >
              {runMilestones.map((name, index) => (
                <li
                  aria-current={index === milestone ? 'step' : undefined}
                  className={cn(
                    'flex items-center gap-2 text-sm',
                    index === milestone
                      ? 'font-semibold text-inverse-foreground'
                      : index < milestone
                        ? 'text-inverse-foreground'
                        : 'text-inverse-muted'
                  )}
                  key={name}
                >
                  <span
                    aria-hidden="true"
                    className={cn(
                      'size-1.5 rounded-pill',
                      index <= milestone ? 'bg-lichen' : 'bg-inverse-muted/50'
                    )}
                  />
                  {name}
                </li>
              ))}
            </ol>
            <span className="font-mono text-sm text-inverse-muted">
              {formatElapsed(elapsedSeconds)}
            </span>
          </>
        ) : null}
        {cancelError ? (
          <Alert className="w-full text-left" variant="destructive">
            {cancelError}
          </Alert>
        ) : null}
        <div className="mt-2 flex flex-wrap justify-center gap-3">
          {ended ? (
            <Button
              asChild
              className="focus-visible:ring-lichen focus-visible:ring-offset-hero"
              variant="accent"
            >
              <Link href="/analyses/new">Start a new analysis</Link>
            </Button>
          ) : null}
          {cancellable ? (
            <Dialog>
              <DialogTrigger asChild>
                <Button variant="inverse">Cancel analysis</Button>
              </DialogTrigger>
              <DialogContent>
                <DialogTitle>Cancel this analysis?</DialogTitle>
                <DialogDescription className="mt-2 text-sm text-muted-foreground">
                  Cancellation is final and schedules temporary inputs and outputs for cleanup.
                </DialogDescription>
                <div className="mt-6 flex justify-end gap-3">
                  <DialogClose asChild>
                    <Button variant="secondary">Keep running</Button>
                  </DialogClose>
                  <Button loading={cancelling} variant="destructive" onClick={onCancel}>
                    Confirm cancellation
                  </Button>
                </div>
              </DialogContent>
            </Dialog>
          ) : null}
        </div>
      </div>
    </main>
  );
};
