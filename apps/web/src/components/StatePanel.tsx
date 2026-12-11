import type { ReactNode } from 'react';
import { BrandMark, ContourTexture } from '@ecosuitability/ui';

type StatePanelProps = {
  actions: ReactNode;
  description: string;
  eyebrow: string;
  title: string;
};

// A calm full-page state (error, not found, unavailable) with the contour-leaf illustration.
// It renders no landmark: callers place it inside their page's <main>.
export const StatePanel: React.FC<StatePanelProps> = ({ actions, description, eyebrow, title }) => (
  <div className="mx-auto flex min-h-full w-full max-w-xl flex-col items-center justify-center px-6 py-16 text-center">
    <div
      aria-hidden="true"
      className="relative isolate flex size-28 items-center justify-center overflow-hidden rounded-2xl border border-border bg-surface-subtle text-primary"
    >
      <ContourTexture className="-z-10 text-foreground" />
      <BrandMark className="size-14" variant="compact" />
    </div>
    <p className="mt-8 text-label uppercase text-eyebrow">{eyebrow}</p>
    <h1 className="mt-3 text-balance font-serif text-heading-2 font-normal sm:text-heading-1">
      {title}
    </h1>
    <p className="mt-4 max-w-md text-body text-muted-foreground">{description}</p>
    <div className="mt-8 flex flex-wrap justify-center gap-3">{actions}</div>
  </div>
);
