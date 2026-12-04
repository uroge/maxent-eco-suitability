import Link from 'next/link';
import type React from 'react';
import { Fingerprint, Layers, Lock } from 'lucide-react';
import { BrandLockup, ContourTexture } from '@ecosuitability/ui';

type AuthShellProps = {
  children: React.ReactNode;
};

const proofPoints = [
  { icon: Layers, label: 'MaxEnt via R maxnet' },
  { icon: Fingerprint, label: 'GIS-ready, checksummed outputs' },
  { icon: Lock, label: 'Private results, kept 48 h' },
];

export const AuthShell: React.FC<AuthShellProps> = ({ children }) => {
  return (
    <main className="grid min-h-screen overflow-x-hidden bg-background text-foreground lg:grid-cols-[minmax(0,1.08fr)_minmax(28rem,0.92fr)] lg:p-4">
      <section className="relative isolate hidden overflow-hidden rounded-2xl bg-hero px-12 py-10 text-hero-foreground lg:flex lg:flex-col lg:justify-between xl:px-16 xl:py-12">
        <ContourTexture className="-z-10 text-hero-foreground" drift />
        <Link
          aria-label="EcoSuitability home"
          className="w-fit rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-lichen focus-visible:ring-offset-4 focus-visible:ring-offset-hero"
          href="/"
        >
          <BrandLockup descriptor="Species & environmental suitability analysis" tone="inverse" />
        </Link>
        <div className="max-w-xl pb-6">
          <p className="text-label uppercase text-lichen">Reproducible spatial modelling</p>
          <h1 className="mt-5 max-w-[16ch] text-balance font-serif text-[clamp(2.5rem,4vw,3.75rem)] font-normal leading-[1.05] tracking-[-0.025em]">
            Every habitat map starts with a field record.
          </h1>
          <p className="mt-5 max-w-lg text-body text-inverse-muted">
            Sign in to validate occurrence data, model habitat suitability and keep every result
            reproducible.
          </p>
          <ul
            aria-label="Why EcoSuitability"
            className="mt-8 flex flex-col gap-3 border-t border-inverse-foreground/15 pt-6 text-sm text-inverse-muted"
          >
            {proofPoints.map(({ icon: Icon, label }) => (
              <li className="flex items-center gap-3" key={label}>
                <Icon aria-hidden="true" className="text-lichen" size={16} />
                {label}
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section className="flex min-w-0 flex-col px-5 py-4 sm:px-8 sm:py-6 lg:items-center lg:justify-center lg:px-12">
        <Link
          aria-label="EcoSuitability home"
          className="mb-10 inline-flex min-h-11 w-fit items-center rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-offset-2 focus-visible:ring-offset-background lg:hidden"
          href="/"
        >
          <BrandLockup layout="app-bar" />
        </Link>
        <div className="mx-auto flex w-full max-w-[28rem] justify-center">{children}</div>
        <p className="mx-auto mt-8 max-w-[28rem] text-center text-xs leading-5 text-muted-foreground">
          Analysis data is temporary and automatically removed after the published retention window.
        </p>
      </section>
    </main>
  );
};
