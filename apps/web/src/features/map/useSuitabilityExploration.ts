'use client';

import { useEffect, useEffectEvent, useReducer, useRef, type RefObject } from 'react';
import type { Map as MapLibreMap } from 'maplibre-gl';
import { useAnalysisApi } from '../analysis/api';
import { createRasterWorker } from '../raster/raster-worker-client';
import type { RasterSummary } from '../raster/raster-worker-protocol';
import { groundFootprint, type ViewFootprint } from './exploration-geometry';
import { registerMapResource } from './map-resources';
import { installSuitabilityOverlay } from './suitability-overlay';
import { createSuitabilityWindowCache } from './suitability-window-cache';

type FootprintSummary = {
  status: 'loading' | 'ready' | 'error';
  data?: RasterSummary;
};

export type ExplorationSession = {
  summarize: (
    footprint: ViewFootprint,
    cutoff: number,
    signal: AbortSignal
  ) => Promise<RasterSummary>;
  loadWindow: ReturnType<typeof createSuitabilityWindowCache>;
  worker: ReturnType<typeof createRasterWorker>;
};

type Overlay = Awaited<ReturnType<typeof installSuitabilityOverlay>>;

export function useSuitabilityExploration(
  analysisId: string,
  mapRef: RefObject<MapLibreMap | null>,
  ready: boolean,
  styleRevision: number,
  bounds: [number, number, number, number],
  cutoff: number
) {
  const { request } = useAnalysisApi();
  const [session, setSession] = useReducer(
    (_previous: ExplorationSession | null, next: ExplorationSession | null) => next,
    null
  );
  const [overlayError, setOverlayError] = useReducer(
    (_previous: boolean, next: boolean) => next,
    false
  );
  const [overlayEstimated, setOverlayEstimated] = useReducer(
    (_previous: boolean, next: boolean) => next,
    false
  );
  const [unavailable, setUnavailable] = useReducer(
    (_previous: boolean, next: boolean) => next,
    false
  );
  const [footprint, setFootprint] = useReducer(
    (_previous: ViewFootprint | null, next: ViewFootprint | null) => next,
    null
  );
  const [attempt, retry] = useReducer((previous: number) => previous + 1, 0);
  const overlay = useRef<Overlay | null>(null);
  const currentCutoff = useEffectEvent(() => cutoff);

  useEffect(() => {
    const controller = new AbortController();
    let worker: ReturnType<typeof createRasterWorker>;
    setUnavailable(false);
    try {
      worker = createRasterWorker();
    } catch {
      setUnavailable(true);
      return;
    }
    const loadWindow = createSuitabilityWindowCache(analysisId, request, worker, controller.signal);
    setSession({
      worker,
      loadWindow,
      async summarize(view, value, signal) {
        const summaries = await Promise.all(
          view.regions.map(async ({ bounds, polygon }) => {
            const { key } = await loadWindow(bounds, signal);
            signal.throwIfAborted();
            controller.signal.throwIfAborted();
            return worker.request('summary', { key, cutoff: value, polygon });
          })
        );
        return summaries.reduce(
          (total, result) => ({
            valid: total.valid + result.valid,
            qualifying: total.qualifying + result.qualifying,
            sum: total.sum + result.sum,
            estimated: total.estimated || result.estimated,
          }),
          { valid: 0, qualifying: 0, sum: 0, estimated: view.estimated }
        );
      },
    });
    return () => {
      controller.abort();
      worker.close();
    };
  }, [analysisId, attempt, request]);

  useEffect(() => {
    const map = mapRef.current;
    if (!ready || !map || !session) {
      return;
    }
    const controller = new AbortController();
    setOverlayError(false);
    setOverlayEstimated(false);
    void installSuitabilityOverlay(
      map,
      bounds,
      currentCutoff(),
      session.loadWindow,
      session.worker,
      controller.signal,
      () => {
        if (!controller.signal.aborted) {
          setOverlayError(true);
        }
      },
      (estimated) => {
        if (!controller.signal.aborted) {
          setOverlayEstimated(estimated);
        }
      }
    )
      .then((layer) => {
        if (controller.signal.aborted) {
          layer.dispose();
        } else {
          overlay.current = layer;
          layer.setCutoff(currentCutoff());
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setOverlayError(true);
        }
      });
    return registerMapResource(map, () => {
      controller.abort();
      overlay.current?.dispose();
      overlay.current = null;
    });
  }, [bounds, mapRef, ready, session, styleRevision]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setOverlayError(false);
      overlay.current?.setCutoff(cutoff);
    }, 70);
    return () => window.clearTimeout(timer);
  }, [cutoff]);

  useEffect(() => {
    const map = mapRef.current;
    if (!ready || !map) {
      return;
    }
    let timer: number | undefined;
    let previous = '';
    const refresh = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        const next = groundFootprint(map);
        const signature = JSON.stringify(next);
        if (signature !== previous) {
          previous = signature;
          setFootprint(next);
        }
      }, 100);
    };
    map.on('moveend', refresh);
    map.on('resize', refresh);
    map.on('terrain', refresh);
    map.on('idle', refresh);
    refresh();
    return registerMapResource(map, () => {
      window.clearTimeout(timer);
      map.off('moveend', refresh);
      map.off('resize', refresh);
      map.off('terrain', refresh);
      map.off('idle', refresh);
    });
  }, [mapRef, ready, styleRevision]);

  return { session, footprint, overlayError, overlayEstimated, unavailable, retry };
}

export function useRasterSummary(
  session: ExplorationSession | null,
  footprint: ViewFootprint | null,
  cutoff: number
) {
  const [summary, setSummary] = useReducer(
    (_previous: FootprintSummary, next: FootprintSummary) => next,
    { status: 'loading' }
  );
  useEffect(() => {
    if (!session || !footprint) {
      return;
    }
    const controller = new AbortController();
    setSummary({ status: 'loading' });
    const timer = window.setTimeout(() => {
      void session.summarize(footprint, cutoff, controller.signal).then(
        (data) => {
          if (!controller.signal.aborted) {
            setSummary({ status: 'ready', data });
          }
        },
        () => {
          if (!controller.signal.aborted) {
            setSummary({ status: 'error' });
          }
        }
      );
    }, 70);
    return () => {
      controller.abort();
      window.clearTimeout(timer);
    };
  }, [cutoff, footprint, session]);
  return summary;
}

export function formatQualifyingShare(qualifying: number, valid: number): string {
  return new Intl.NumberFormat(undefined, { style: 'percent', maximumFractionDigits: 1 }).format(
    qualifying / valid
  );
}
