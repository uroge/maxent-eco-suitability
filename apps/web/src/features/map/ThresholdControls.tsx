'use client';

import type { RefObject } from 'react';
import type { Map as MapLibreMap } from 'maplibre-gl';
import { Button, Slider } from '@ecosuitability/ui';
import type { ExplorationAreaStore } from './exploration-area';
import { AreaSummary } from './AreaSummary';
import {
  formatQualifyingShare,
  useRasterSummary,
  useSuitabilityExploration,
} from './useSuitabilityExploration';

type ThresholdControlsProps = {
  analysisId: string;
  bounds: [number, number, number, number];
  mapRef: RefObject<MapLibreMap | null>;
  drawingRef: RefObject<boolean>;
  ready: boolean;
  styleRevision: number;
  areaStore: ExplorationAreaStore;
  cutoff: number;
  onCutoffChange: (cutoff: number) => void;
  publishedCutoff: number;
};

export const ThresholdControls: React.FC<ThresholdControlsProps> = ({
  analysisId,
  bounds,
  mapRef,
  drawingRef,
  ready,
  styleRevision,
  areaStore,
  cutoff,
  onCutoffChange,
  publishedCutoff,
}) => {
  const { session, footprint, overlayError, overlayEstimated, unavailable, retry } =
    useSuitabilityExploration(analysisId, mapRef, ready, styleRevision, bounds, cutoff);
  const summary = useRasterSummary(session, footprint, cutoff);

  return (
    <div className="space-y-2">
      <p className="text-xs text-muted-foreground">
        Exploratory view. Published results and downloads use {publishedCutoff.toString()}.
      </p>
      <div className="flex items-center justify-between gap-2">
        <span>Suitability cutoff</span>
        <output>{cutoff.toString()}</output>
      </div>
      <Slider
        value={[cutoff]}
        min={0}
        max={1}
        step={0.001}
        thumbLabel="Exploratory suitability cutoff"
        disabled={unavailable}
        onValueChange={([value]) => {
          if (value !== undefined) {
            onCutoffChange(value);
          }
        }}
      />
      <Button size="sm" variant="outline" onClick={() => onCutoffChange(publishedCutoff)}>
        Reset to published cutoff
      </Button>
      <p className="text-xs" role="status">
        {unavailable || summary.status === 'error' ? (
          'Ground footprint summary unavailable.'
        ) : summary.status === 'loading' ? (
          'Calculating ground footprint…'
        ) : summary.data?.valid ? (
          <>
            {summary.data.estimated ? 'Estimated ground footprint' : 'Ground footprint'}:{' '}
            {formatQualifyingShare(summary.data.qualifying, summary.data.valid)} of valid cells meet
            the cutoff.
          </>
        ) : (
          'No valid cells in the ground footprint.'
        )}
      </p>
      {overlayEstimated ? (
        <p className="text-xs" role="status">
          Estimated overlay from reduced-resolution data. Zoom in to see exact cells.
        </p>
      ) : null}
      {overlayError ? (
        <p className="text-xs" role="status">
          Some overlay tiles are unavailable.
        </p>
      ) : null}
      {overlayError || unavailable || summary.status === 'error' ? (
        <Button size="sm" variant="outline" onClick={retry}>
          Retry exploration
        </Button>
      ) : null}
      <AreaSummary
        mapRef={mapRef}
        drawingRef={drawingRef}
        areaStore={areaStore}
        ready={ready}
        styleRevision={styleRevision}
        session={session}
        cutoff={cutoff}
        onRetry={retry}
      />
    </div>
  );
};
