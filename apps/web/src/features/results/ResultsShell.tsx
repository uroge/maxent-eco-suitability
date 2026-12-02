'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState, type ReactNode } from 'react';
import {
  BrandLockup,
  Dialog,
  DialogClose,
  DialogDescription,
  DialogTitle,
  DialogTrigger,
  IconButton,
  SheetContent,
  cn,
} from '@ecosuitability/ui';
import { Menu, X } from 'lucide-react';
import { AccountControl } from '@/components/AccountControl';
import { AnalysisIdChip } from '../analysis/AnalysisIdChip';
import { AnalysisName } from '../analysis/AnalysisName';
import { useAnalysis } from '../analysis/useAnalysis';
import { DownloadBundleButton } from './DownloadBundleButton';
import { ResultsStatusChip } from './ResultsStatusChip';

const sections = [
  { suffix: '', label: 'Overview', key: 'overview' },
  { suffix: '/map', label: 'Map', key: 'map' },
  { suffix: '/diagnostics', label: 'Diagnostics', key: 'diagnostics' },
  { suffix: '/downloads', label: 'Downloads', key: 'downloads' },
] as const;

type ResultsShellProps = {
  analysisId: string;
  children: ReactNode;
};

const useMinuteClock = (): number => {
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const interval = window.setInterval(() => setNow(Date.now()), 60_000);

    return () => window.clearInterval(interval);
  }, []);

  return now;
};

export const ResultsShell: React.FC<ResultsShellProps> = ({ analysisId, children }) => {
  const pathname = usePathname();
  const analysis = useAnalysis(analysisId);
  const now = useMinuteClock();
  const basePath = `/analyses/${analysisId}`;
  const current =
    pathname === basePath ? 'overview' : pathname.slice(basePath.length + 1).split('/')[0];
  const currentLabel = sections.find((section) => section.key === current)?.label ?? 'Results';

  return (
    <main className="flex h-full min-h-0 flex-col overflow-hidden bg-background">
      <header className="shrink-0 border-b border-border bg-surface">
        <div className="flex min-h-15 flex-wrap items-center gap-x-4 gap-y-2 px-4 py-2 sm:px-5">
          <div className="flex min-w-0 flex-1 items-center gap-3">
            <Link
              aria-label="EcoSuitability home"
              className="flex min-h-10 shrink-0 items-center rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
              href="/"
            >
              <BrandLockup className="[&>span]:hidden xl:[&>span]:block" layout="app-bar" />
            </Link>
            <span aria-hidden="true" className="h-6 w-px shrink-0 bg-border" />
            <AnalysisName analysisId={analysisId} className="min-w-0" />
            <span className="hidden sm:inline-flex">
              <ResultsStatusChip
                expiresAt={analysis.data?.analysis.expiresAt}
                now={now}
                status={analysis.data?.analysis.status}
              />
            </span>
          </div>
          <nav
            aria-label="Result sections"
            className="order-last hidden w-full gap-1 rounded-xl bg-muted p-1 sm:flex md:order-none md:w-auto"
          >
            {sections.map(({ key, label, suffix }) => (
              <Link
                aria-current={current === key ? 'page' : undefined}
                className={cn(
                  'flex min-h-10 flex-1 items-center justify-center rounded-lg px-3.5 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus md:flex-none',
                  current === key && 'bg-surface font-semibold text-foreground shadow-card'
                )}
                href={`${basePath}${suffix}`}
                key={key}
              >
                {label}
              </Link>
            ))}
          </nav>
          <div className="flex shrink-0 items-center gap-2">
            <span className="hidden 2xl:inline-flex">
              <AnalysisIdChip analysisId={analysisId} />
            </span>
            <DownloadBundleButton analysisId={analysisId} />
            <AccountControl />
            <Dialog>
              <DialogTrigger asChild>
                <IconButton className="sm:hidden" label={`Result sections: ${currentLabel}`}>
                  <Menu aria-hidden="true" size={18} />
                </IconButton>
              </DialogTrigger>
              <SheetContent>
                <DialogTitle>Result sections</DialogTitle>
                <DialogDescription className="mt-1 text-sm text-muted-foreground">
                  Choose a result view.
                </DialogDescription>
                <DialogClose asChild>
                  <IconButton className="absolute right-3 top-3" label="Close result navigation">
                    <X aria-hidden="true" size={18} />
                  </IconButton>
                </DialogClose>
                <nav aria-label="Mobile result sections" className="mt-6 grid gap-1">
                  {sections.map(({ key, label, suffix }) => (
                    <DialogClose asChild key={key}>
                      <Link
                        aria-current={current === key ? 'page' : undefined}
                        className={cn(
                          'flex min-h-11 items-center rounded-lg px-3 text-sm font-medium text-muted-foreground hover:bg-muted',
                          current === key && 'bg-selected text-selected-foreground'
                        )}
                        href={`${basePath}${suffix}`}
                      >
                        {label}
                      </Link>
                    </DialogClose>
                  ))}
                </nav>
                <div className="mt-6 flex flex-wrap gap-2 border-t border-border pt-5">
                  <ResultsStatusChip
                    expiresAt={analysis.data?.analysis.expiresAt}
                    now={now}
                    status={analysis.data?.analysis.status}
                  />
                  <AnalysisIdChip analysisId={analysisId} />
                </div>
              </SheetContent>
            </Dialog>
          </div>
        </div>
      </header>
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">{children}</div>
    </main>
  );
};
