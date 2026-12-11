'use client';

import { useState, type RefObject } from 'react';
import type { Map as MapLibreMap } from 'maplibre-gl';
import { Button, Card } from '@ecosuitability/ui';
import { QueryStateAlert } from '../analysis/QueryStateAlert';
import { useAnalysisOverview } from '../analysis/useAnalysisOverview';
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
  const overview = useAnalysisOverview(analysisId);

  return (
    <div className="flex min-h-0 flex-col items-start gap-2">
      <Button
        className="pointer-events-auto"
        size="sm"
        variant="floating"
        aria-expanded={open}
        disabled={!ready && !open}
        onClick={() => setOpen(!open)}
      >
        Explore threshold
      </Button>
      {open ? (
        <Card
          aria-label="Threshold exploration"
          className="pointer-events-auto max-h-[40dvh] w-full overflow-y-auto p-4 text-sm"
          variant="floating"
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
            <QueryStateAlert
              error={overview.error}
              title="Published cutoff unavailable"
              onRetry={() => void overview.refetch()}
            />
          ) : (
            <p role="status">Loading the published cutoff…</p>
          )}
        </Card>
      ) : null}
    </div>
  );
};
