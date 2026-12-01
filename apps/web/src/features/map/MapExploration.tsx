'use client';

import { useState, type RefObject } from 'react';
import type { Map as MapLibreMap } from 'maplibre-gl';
import { useQuery } from '@tanstack/react-query';
import { analysisResultOverviewResponseSchema } from '@ecosuitability/contracts';
import { Button } from '@ecosuitability/ui';
import { analysisKeys, useAnalysisApi } from '../analysis/api';
import { createExplorationAreaStore } from './exploration-area';
import { ThresholdControls } from './ThresholdControls';

type MapExplorationProps = {
  analysisId: string;
  bounds: [number, number, number, number];
  mapRef: RefObject<MapLibreMap | null>;
  drawingRef: RefObject<boolean>;
  ready: boolean;
  styleRevision: number;
};

export const MapExploration: React.FC<MapExplorationProps> = ({
  analysisId,
  bounds,
  mapRef,
  drawingRef,
  ready,
  styleRevision,
}) => {
  const [open, setOpen] = useState(false);
  const [cutoff, setCutoff] = useState<number | null>(null);
  const [areaStore] = useState(createExplorationAreaStore);
  const api = useAnalysisApi();
  const overview = useQuery({
    enabled: open,
    queryKey: analysisKeys.overview(analysisId),
    queryFn: ({ signal }) =>
      api.json(
        `/v1/analyses/${analysisId}/results/overview`,
        analysisResultOverviewResponseSchema,
        { signal }
      ),
  });

  return (
    <div className="absolute bottom-10 left-3 top-25 z-10 flex max-w-[min(18rem,calc(100%-4rem))] flex-col items-start gap-2 pointer-events-none lg:top-3">
      <Button
        className="pointer-events-auto"
        size="sm"
        variant="secondary"
        aria-expanded={open}
        disabled={!ready && !open}
        onClick={() => setOpen(!open)}
      >
        Explore threshold
      </Button>
      {open ? (
        <section
          aria-label="Threshold exploration"
          className="pointer-events-auto w-full overflow-y-auto rounded-lg border border-border bg-surface p-3 text-sm shadow"
        >
          {overview.data ? (
            <ThresholdControls
              analysisId={analysisId}
              bounds={bounds}
              mapRef={mapRef}
              drawingRef={drawingRef}
              ready={ready}
              styleRevision={styleRevision}
              areaStore={areaStore}
              cutoff={cutoff ?? overview.data.overview.metrics.threshold.threshold}
              onCutoffChange={setCutoff}
              publishedCutoff={overview.data.overview.metrics.threshold.threshold}
            />
          ) : overview.isError ? (
            <p role="status">
              Published cutoff unavailable.{' '}
              <Button variant="ghost" size="sm" onClick={() => void overview.refetch()}>
                Retry
              </Button>
            </p>
          ) : (
            <p role="status">Loading the published cutoff…</p>
          )}
        </section>
      ) : null}
    </div>
  );
};
