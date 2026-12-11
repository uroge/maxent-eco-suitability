import Link from 'next/link';
import { Activity, ArrowRight, Clock, Fingerprint, Lock, Map, Upload } from 'lucide-react';
import {
  analysisArtifactSpecifications,
  type AnalysisArtifactKind,
} from '@ecosuitability/contracts';
import { BrandMark, Button, Card, ContourTexture } from '@ecosuitability/ui';
import { AppHeader } from '@/components/AppHeader';
import { HeroSuitabilityMap } from '@/components/HeroSuitabilityMap';
import { SectionHeading } from '@/components/SectionHeading';
import { MapLegend } from '@/features/map/MapLegend';
import { suitabilityLegendEntries } from '@/features/map/suitability-legend';
import { artifactDescriptions } from '@/features/results/artifact-descriptions';
import { ArtifactPreview } from '@/features/results/ArtifactPreview';

const trustSignals = [
  { icon: Lock, label: 'Private by default' },
  { icon: Clock, label: 'Results kept 48 h' },
  { icon: Fingerprint, label: 'Seeds and checksums' },
];

const workflow = [
  {
    description: 'Provide one occurrence dataset and selected environmental GeoTIFF predictors.',
    icon: Upload,
    step: '01',
    title: 'Upload data',
  },
  {
    description: 'Validate inputs, configure maxnet, and run a deterministic suitability model.',
    icon: Activity,
    step: '02',
    title: 'Model suitability',
  },
  {
    description: 'Review a suitability map, diagnostics, response curves, and verified outputs.',
    icon: Map,
    step: '03',
    title: 'Explore results',
  },
];

const outputKinds: readonly AnalysisArtifactKind[] = [
  'suitability-raster',
  'suitability-threshold-raster',
  'occurrences',
  'response-curves',
  'variable-importance',
  'execution-summary',
];

const landingOutputs = outputKinds.flatMap((kind) =>
  analysisArtifactSpecifications.filter((specification) => specification.kind === kind)
);

const methodologyTerms = [
  { term: 'Algorithm', detail: 'MaxEnt fitted with the R maxnet package.' },
  {
    term: 'Threshold',
    detail: 'Maximum sensitivity plus specificity, applied to the continuous map.',
  },
  {
    term: 'Projection',
    detail: 'Your predictors’ coordinate system is kept; nothing is silently reprojected.',
  },
  {
    term: 'Reproducibility',
    detail: 'Fixed seed, analysis and dataset IDs, and a checksum for every output.',
  },
  {
    term: 'Inputs',
    detail:
      'CSV, XLSX, GeoJSON, GPKG or Shapefile occurrences, with GeoTIFF predictors (optionally zipped).',
  },
];

const footerLinks = [
  { href: '/methodology', label: 'Methodology' },
  { href: '/privacy', label: 'Privacy' },
  { href: '/terms', label: 'Terms' },
];

export default function Home() {
  return (
    <div className="min-h-screen overflow-x-hidden bg-background text-foreground">
      <AppHeader />
      <main>
        <section className="px-4 pb-10 pt-4 sm:px-6 lg:px-8">
          <div className="relative isolate grid overflow-hidden rounded-2xl bg-hero text-hero-foreground lg:min-h-[36rem] lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
            <ContourTexture className="-z-10 text-hero-foreground" />
            <div className="flex min-w-0 flex-col justify-center px-6 py-12 sm:px-10 lg:px-14 lg:py-16">
              <p className="text-label uppercase text-lichen">Species distribution modelling</p>
              <h1 className="mt-4 max-w-[14ch] text-balance font-serif text-[clamp(2.5rem,5.2vw,var(--type-display))] font-normal leading-[1.04] tracking-[-0.025em]">
                From field observations to habitat maps.
              </h1>
              <p className="mt-6 max-w-[34rem] text-body text-inverse-muted">
                Upload occurrence records and environmental rasters. EcoSuitability checks your
                data, fits a MaxEnt model with R maxnet, and returns georeferenced suitability maps
                with everything needed to reproduce them.
              </p>
              <div className="mt-8 flex flex-wrap items-center gap-3">
                <Button
                  asChild
                  className="focus-visible:ring-lichen focus-visible:ring-offset-hero"
                  size="lg"
                  variant="accent"
                >
                  <Link href="/analyses/new">
                    Start analysis
                    <ArrowRight aria-hidden="true" size={17} />
                  </Link>
                </Button>
                <Button asChild size="lg" variant="inverse">
                  <Link href="/analyses/new?example=1">Try the example dataset</Link>
                </Button>
              </div>
              <a
                className="mt-4 inline-flex min-h-11 items-center self-start rounded-lg text-sm font-medium text-inverse-muted underline decoration-inverse-foreground/30 underline-offset-4 transition-colors hover:text-inverse-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-lichen focus-visible:ring-offset-2 focus-visible:ring-offset-hero"
                href="#methodology"
              >
                Read the methodology
              </a>
              <ul
                aria-label="What you can rely on"
                className="mt-8 flex flex-wrap gap-x-6 gap-y-2 border-t border-inverse-foreground/15 pt-6 text-sm text-inverse-muted"
              >
                {trustSignals.map(({ icon: Icon, label }) => (
                  <li className="flex items-center gap-2" key={label}>
                    <Icon aria-hidden="true" className="text-lichen" size={15} />
                    {label}
                  </li>
                ))}
              </ul>
            </div>
            <div className="relative m-3 min-w-0 aspect-square overflow-hidden rounded-xl sm:aspect-[4/3] lg:m-4 lg:ml-0 lg:aspect-auto">
              <HeroSuitabilityMap className="absolute inset-0" />
              <Card
                aria-label="Example result"
                className="absolute left-3 top-3 max-w-56 px-4 py-3 text-foreground sm:left-4 sm:top-4"
                role="group"
                variant="floating"
              >
                <p className="text-label uppercase text-eyebrow">Example result</p>
                <p className="mt-1 font-serif text-heading-3 italic">Synthetic species</p>
                <p className="mt-1 hidden text-xs text-muted-foreground sm:block">
                  Illustrative continuous suitability in the Terrain ramp
                </p>
              </Card>
              <MapLegend
                className="absolute bottom-3 right-3 w-44 sm:bottom-4 sm:right-4 sm:w-56"
                legend={suitabilityLegendEntries('terrain')}
                threshold={undefined}
              />
            </div>
          </div>
        </section>

        <section
          aria-labelledby="workflow-heading"
          className="mx-auto max-w-7xl px-6 py-16 sm:px-10 lg:px-12 lg:py-24"
        >
          <SectionHeading eyebrow="How it works" id="workflow-heading">
            Three steps from records to a map.
          </SectionHeading>
          <ol className="mt-10 grid gap-5 lg:grid-cols-3">
            {workflow.map(({ description, icon: Icon, step, title }) => (
              <li key={step}>
                <Card className="flex h-full min-w-0 flex-col gap-6 p-6">
                  <div className="flex items-start justify-between">
                    <span
                      aria-hidden="true"
                      className="font-serif text-display font-light leading-none text-muted-foreground"
                    >
                      {step}
                    </span>
                    <span className="inline-flex size-11 shrink-0 items-center justify-center rounded-xl border border-border text-primary">
                      <Icon aria-hidden="true" size={22} strokeWidth={1.6} />
                    </span>
                  </div>
                  <div className="min-w-0">
                    <h3 className="text-heading-3">{title}</h3>
                    <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                      {description}
                    </p>
                  </div>
                </Card>
              </li>
            ))}
          </ol>
        </section>

        <section
          aria-labelledby="outputs-heading"
          className="border-y border-border bg-surface-subtle"
        >
          <div className="mx-auto max-w-7xl px-6 py-16 sm:px-10 lg:px-12 lg:py-24">
            <SectionHeading eyebrow="What you get" id="outputs-heading">
              GIS-ready outputs you can verify.
            </SectionHeading>
            <p className="mt-4 max-w-2xl text-body text-muted-foreground">
              Every run returns georeferenced rasters, validated records and model diagnostics, each
              with a SHA-256 checksum and bundled into one verified ZIP.
            </p>
            <ul className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {landingOutputs.map((output) => (
                <li key={output.kind}>
                  <Card className="flex h-full flex-col gap-4 p-5">
                    <ArtifactPreview kind={output.kind} />
                    <div>
                      <p className="font-mono text-sm font-medium">{output.filename}</p>
                      <p className="mt-1 text-sm text-muted-foreground">
                        {artifactDescriptions[output.kind]}
                      </p>
                    </div>
                  </Card>
                </li>
              ))}
            </ul>
          </div>
        </section>

        <section
          aria-labelledby="methodology-heading"
          className="mx-auto grid max-w-7xl scroll-mt-20 gap-10 px-6 py-16 sm:px-10 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] lg:px-12 lg:py-24"
          id="methodology"
        >
          <div>
            <SectionHeading eyebrow="Methodology" id="methodology-heading">
              Open, reproducible methodology.
            </SectionHeading>
            <p className="mt-4 text-body text-muted-foreground">
              The model, its settings and every input check are recorded, so anyone can rerun an
              analysis and get the same map.
            </p>
            <Link
              className="mt-6 inline-flex min-h-11 items-center gap-2 rounded-lg text-sm font-semibold text-primary underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-offset-2 focus-visible:ring-offset-background"
              href="/methodology"
            >
              Read the full methodology
              <ArrowRight aria-hidden="true" size={15} />
            </Link>
          </div>
          <dl className="divide-y divide-border border-y border-border">
            {methodologyTerms.map(({ term, detail }) => (
              <div
                className="grid gap-1 py-5 sm:grid-cols-[10rem_minmax(0,1fr)] sm:gap-6"
                key={term}
              >
                <dt className="text-label uppercase text-eyebrow">{term}</dt>
                <dd className="text-sm text-foreground">{detail}</dd>
              </div>
            ))}
          </dl>
        </section>
      </main>

      <footer className="border-t border-border py-6 text-sm text-muted-foreground" id="footer">
        <div className="mx-auto flex max-w-7xl flex-col px-6 sm:px-10 lg:px-12 gap-4 sm:flex-row sm:items-center sm:justify-between">
          <Link
            aria-label="EcoSuitability home"
            className="inline-flex min-h-11 items-center gap-2 rounded-lg text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-offset-2 focus-visible:ring-offset-background"
            href="/"
          >
            <BrandMark className="size-6 text-primary" variant="compact" />
            <span className="font-serif text-base">EcoSuitability</span>
          </Link>
          <nav aria-label="Footer navigation" className="flex gap-2">
            {footerLinks.map(({ href, label }) => (
              <Link
                className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-lg px-2 transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-offset-2 focus-visible:ring-offset-background"
                href={href}
                key={href}
              >
                {label}
              </Link>
            ))}
          </nav>
        </div>
      </footer>
    </div>
  );
}
