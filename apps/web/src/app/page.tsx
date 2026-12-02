import Link from 'next/link';
import { Activity, ArrowRight, Check, Clock, Fingerprint, Lock, Map, Upload } from 'lucide-react';
import { Button, Card, ContourTexture } from '@ecosuitability/ui';
import { AppHeader } from '@/components/AppHeader';
import { HeroSuitabilityMap } from '@/components/HeroSuitabilityMap';
import { MapLegend } from '@/features/map/MapLegend';
import { suitabilityLegendEntries } from '@/features/map/suitability-legend';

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

const referenceSections = [
  {
    items: [
      'CSV, XLSX, GeoJSON, GPKG, or Shapefile occurrence data',
      'GeoTIFF environmental predictors',
      'ZIP archives containing one GeoTIFF predictor',
      'WGS 84 coordinates where applicable',
    ],
    title: 'Accepted formats',
  },
  {
    items: [
      'suitability.tif continuous raster output',
      'occurrences.geojson validated occurrence records',
      'metrics, variable importance, and response-curve JSON',
      'threshold raster, vectors, provenance, logs, and a verified ZIP bundle',
    ],
    title: 'Outputs',
  },
  {
    items: [
      'MaxEnt modelling via the R maxnet package',
      'Maximum sensitivity plus specificity threshold',
      'No silent reprojection or data modification',
      'Reproducible seed, IDs, and checksums',
    ],
    title: 'Methodology',
  },
];

export default function Home() {
  return (
    <main className="min-h-screen overflow-x-hidden bg-background text-foreground">
      <AppHeader />
      <section className="px-4 pb-10 pt-4 sm:px-6 lg:px-8">
        <div className="relative isolate grid overflow-hidden rounded-2xl bg-hero text-hero-foreground lg:min-h-[36rem] lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
          <ContourTexture className="-z-10 text-hero-foreground" />
          <div className="flex min-w-0 flex-col justify-center px-6 py-12 sm:px-10 lg:px-14 lg:py-16">
            <p className="text-label uppercase text-lichen">Species distribution modelling</p>
            <h1 className="mt-4 max-w-[14ch] text-balance font-serif text-[clamp(2.5rem,5.2vw,var(--type-display))] font-normal leading-[1.04] tracking-[-0.025em]">
              From field observations to habitat maps.
            </h1>
            <p className="mt-6 max-w-[34rem] text-body text-inverse-muted">
              Upload occurrence records and environmental rasters. EcoSuitability checks your data,
              fits a MaxEnt model with R maxnet, and returns georeferenced suitability maps with
              everything needed to reproduce them.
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

      <section className="border-b border-border px-6 py-14 sm:px-10 lg:px-16">
        <p className="mb-8 text-label uppercase text-muted-foreground">How it works</p>
        <div className="grid gap-8 lg:grid-cols-3">
          {workflow.map(({ description, icon: Icon, step, title }) => (
            <article className="flex min-w-0 gap-5" key={step}>
              <span className="inline-flex size-11 shrink-0 items-center justify-center rounded-xl bg-primary text-primary-foreground">
                <Icon aria-hidden="true" size={24} />
              </span>
              <div className="min-w-0">
                <p className="mb-1 text-label uppercase text-muted-foreground">{step}</p>
                <h2 className="mb-2 text-base font-semibold text-foreground">{title}</h2>
                <p className="text-sm leading-relaxed text-muted-foreground">{description}</p>
              </div>
            </article>
          ))}
        </div>
      </section>

      <section
        id="methodology"
        className="grid divide-y divide-border border-b border-border lg:grid-cols-3 lg:divide-x lg:divide-y-0"
      >
        {referenceSections.map(({ items, title }) => (
          <article className="px-6 py-10 sm:px-10 lg:px-12" key={title}>
            <h2 className="text-label uppercase text-muted-foreground">{title}</h2>
            <ul className="mt-4 space-y-2.5">
              {items.map((item) => (
                <li className="flex items-start gap-2.5 text-sm text-foreground" key={item}>
                  <Check aria-hidden="true" className="mt-0.5 shrink-0 text-success" size={14} />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </article>
        ))}
      </section>

      <footer
        id="footer"
        className="flex flex-col gap-4 px-6 py-6 text-sm text-muted-foreground sm:flex-row sm:items-center sm:justify-between sm:px-10 lg:px-16"
      >
        <p>EcoSuitability — Species &amp; Environmental Suitability Analysis</p>
        <nav aria-label="Footer navigation" className="flex gap-5">
          <Link className="hover:text-foreground" href="/methodology">
            Methodology
          </Link>
          <Link className="hover:text-foreground" href="/privacy">
            Privacy
          </Link>
          <Link className="hover:text-foreground" href="/terms">
            Terms
          </Link>
        </nav>
      </footer>
    </main>
  );
}
