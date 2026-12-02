'use client';

import Link from 'next/link';
import { Check, ChevronDown, X } from 'lucide-react';
import {
  Button,
  Dialog,
  DialogClose,
  DialogDescription,
  DialogTitle,
  DialogTrigger,
  IconButton,
  SheetContent,
  cn,
} from '@ecosuitability/ui';

const steps = [
  { key: 'data', label: 'Data' },
  { key: 'validation', label: 'Validation' },
  { key: 'configuration', label: 'Configuration' },
  { key: 'review', label: 'Review' },
] as const;

export type SetupStep = (typeof steps)[number]['key'];

type StepState = 'done' | 'current' | 'locked';

type StepView = {
  key: SetupStep;
  label: string;
  number: number;
  state: StepState;
};

export const setupStepStates = (current: SetupStep): StepView[] => {
  const currentIndex = steps.findIndex(({ key }) => key === current);

  return steps.map(({ key, label }, index) => ({
    key,
    label,
    number: index + 1,
    state: index < currentIndex ? 'done' : index === currentIndex ? 'current' : 'locked',
  }));
};

const lockedReason = 'Complete the previous steps first';

type StepMarkerProps = {
  step: StepView;
};

const StepMarker: React.FC<StepMarkerProps> = ({ step }) => (
  <span
    aria-hidden="true"
    className={cn(
      'inline-flex size-8 shrink-0 items-center justify-center rounded-pill font-mono text-xs',
      step.state === 'done' && 'bg-primary text-primary-foreground',
      step.state === 'current' &&
        'border-2 border-primary font-semibold text-primary ring-4 ring-selected',
      step.state === 'locked' && 'border border-border-strong text-muted-foreground'
    )}
  >
    {step.state === 'done' ? <Check size={15} strokeWidth={2.5} /> : step.number}
  </span>
);

type StepItemProps = Omit<React.ComponentProps<typeof Link>, 'href'> & {
  analysisId: string;
  step: StepView;
};

// Spreads received props and ref so it can sit inside Radix `asChild` slots.
const StepItem: React.FC<StepItemProps> = ({ analysisId, className, step, ...props }) => {
  const content = (
    <>
      <StepMarker step={step} />
      <span
        className={cn(
          'text-sm',
          step.state !== 'current' && 'sr-only md:not-sr-only',
          step.state === 'current' && 'font-semibold text-foreground',
          step.state === 'done' && 'text-foreground',
          step.state === 'locked' && 'text-muted-foreground'
        )}
      >
        {step.label}
      </span>
      {step.state === 'done' ? <span className="sr-only">(completed)</span> : null}
      {step.state === 'locked' ? <span className="sr-only">({lockedReason})</span> : null}
    </>
  );

  if (step.state === 'locked') {
    return (
      <span
        aria-disabled="true"
        className="inline-flex min-h-11 cursor-not-allowed items-center gap-2.5"
        title={lockedReason}
      >
        {content}
      </span>
    );
  }

  return (
    <Link
      aria-current={step.state === 'current' ? 'step' : undefined}
      className={cn(
        'inline-flex min-h-11 items-center gap-2.5 rounded-lg pr-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus',
        className
      )}
      href={`/analyses/${analysisId}/setup/${step.key}`}
      {...props}
    >
      {content}
    </Link>
  );
};

type SetupStepperProps = {
  analysisId: string;
  current: SetupStep;
};

export const SetupStepper: React.FC<SetupStepperProps> = ({ analysisId, current }) => {
  const views = setupStepStates(current);
  const active = views[steps.findIndex(({ key }) => key === current)] ?? views[0]!;

  return (
    <>
      <nav aria-label="Analysis setup" className="hidden sm:block">
        <ol className="flex items-center">
          {views.map((step, index) => (
            <li className="flex flex-1 items-center gap-3 last:flex-none" key={step.key}>
              <StepItem analysisId={analysisId} step={step} />
              {index < views.length - 1 ? (
                <span
                  aria-hidden="true"
                  className={cn(
                    'mr-3 h-0.5 min-w-6 flex-1 rounded-pill',
                    step.state === 'done' ? 'bg-primary' : 'bg-border'
                  )}
                  data-connector={step.state === 'done' ? 'filled' : 'empty'}
                />
              ) : null}
            </li>
          ))}
        </ol>
      </nav>
      <Dialog>
        <DialogTrigger asChild>
          <Button className="w-full justify-between sm:hidden" variant="secondary">
            <span>
              Step {active.number} of {views.length} · {active.label}
            </span>
            <ChevronDown aria-hidden="true" size={16} />
          </Button>
        </DialogTrigger>
        <SheetContent>
          <DialogTitle>Analysis setup</DialogTitle>
          <DialogDescription className="mt-1 text-sm text-muted-foreground">
            Completed steps stay editable until you queue the run.
          </DialogDescription>
          <DialogClose asChild>
            <IconButton className="absolute right-3 top-3" label="Close setup navigation">
              <X aria-hidden="true" size={18} />
            </IconButton>
          </DialogClose>
          <nav aria-label="Mobile analysis setup" className="mt-6">
            <ol className="grid gap-1">
              {views.map((step) => (
                <li key={step.key}>
                  {step.state === 'locked' ? (
                    <StepItem analysisId={analysisId} step={step} />
                  ) : (
                    <DialogClose asChild>
                      <StepItem analysisId={analysisId} step={step} />
                    </DialogClose>
                  )}
                </li>
              ))}
            </ol>
          </nav>
        </SheetContent>
      </Dialog>
    </>
  );
};
