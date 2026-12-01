'use client';

import { useCallback, useEffect, useId, useReducer, useRef, useState, type RefObject } from 'react';
import type { Map as MapLibreMap } from 'maplibre-gl';
import type { GeoJSONStoreFeatures, TerraDraw } from 'terra-draw';
import { Button } from '@ecosuitability/ui';
import { polygonRegion, type ViewFootprint } from './exploration-geometry';
import { registerMapResource } from './map-resources';
import { suitabilityColor } from './suitability-overlay';
import {
  formatQualifyingShare,
  useRasterSummary,
  type ExplorationSession,
} from './useSuitabilityExploration';

type AreaSummaryProps = {
  mapRef: RefObject<MapLibreMap | null>;
  drawingRef: RefObject<boolean>;
  ready: boolean;
  styleRevision: number;
  session: ExplorationSession | null;
  cutoff: number;
  onRetry: () => void;
};

type DrawingState = {
  available: boolean;
  hasArea: boolean;
  mode: 'idle' | 'drawing' | 'editing';
  footprint: ViewFootprint | null;
  error?: string;
};

const initialState: DrawingState = {
  available: false,
  hasArea: false,
  mode: 'idle',
  footprint: null,
};

export const AreaSummary: React.FC<AreaSummaryProps> = ({
  mapRef,
  drawingRef,
  ready,
  styleRevision,
  session,
  cutoff,
  onRetry,
}) => {
  const [state, update] = useReducer(
    (previous: DrawingState, next: Partial<DrawingState>) => ({ ...previous, ...next }),
    initialState
  );
  const drawRef = useRef<TerraDraw | null>(null);
  const saved = useRef<GeoJSONStoreFeatures | null>(null);
  const restoreInspection = useRef<number | undefined>(undefined);
  const coordinateId = useId();
  const [coordinates, setCoordinates] = useState<string | null>(null);
  const summary = useRasterSummary(session, state.footprint, cutoff);

  const stopInteraction = useCallback(() => {
    const draw = drawRef.current;
    draw?.setMode('static');
    window.clearTimeout(restoreInspection.current);
    restoreInspection.current = window.setTimeout(() => {
      drawingRef.current = false;
    }, 100);
    update({ mode: 'idle' });
  }, [drawingRef]);

  function complete(feature: GeoJSONStoreFeatures, simple: boolean) {
    if (feature.geometry.type !== 'Polygon') {
      return;
    }
    saved.current = { ...feature, properties: { mode: 'polygon' } };
    update({ hasArea: true });
    try {
      if (!simple) {
        throw new Error('Edit the area so its edges do not cross.');
      }
      const region = polygonRegion(feature.geometry.coordinates[0] ?? []);
      update({ footprint: { regions: [region], estimated: false }, error: undefined });
    } catch (error) {
      update({
        footprint: null,
        error: error instanceof Error ? error.message : 'Area unavailable.',
      });
    }
  }

  const actions = useRef<{ finish: () => void; setCoordinates: (text: string) => void } | null>(
    null
  );

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready) {
      return;
    }
    let disposed = false;
    let draw: TerraDraw | undefined;
    void Promise.all([import('terra-draw'), import('terra-draw-maplibre-gl-adapter')])
      .then(
        ([
          { TerraDraw, TerraDrawPolygonMode, TerraDrawSelectMode, ValidateNotSelfIntersecting },
          { TerraDrawMapLibreGLAdapter },
        ]) => {
          if (disposed) {
            return;
          }
          const color = suitabilityColor();
          draw = new TerraDraw({
            adapter: new TerraDrawMapLibreGLAdapter({ map, coordinatePrecision: 9 }),
            modes: [
              new TerraDrawPolygonMode({
                keyEvents: { finish: 'Enter', cancel: null },
                styles: { fillColor: color, fillOpacity: 0.15, outlineColor: color },
              }),
              new TerraDrawSelectMode({
                allowManualDeselection: false,
                keyEvents: { deselect: null, delete: null, rotate: null, scale: null },
                flags: {
                  polygon: {
                    feature: {
                      coordinates: { draggable: true, midpoints: true, deletable: true },
                      selfIntersectable: false,
                    },
                  },
                },
                styles: {
                  selectedPolygonColor: color,
                  selectedPolygonFillOpacity: 0.15,
                  selectedPolygonOutlineColor: color,
                },
              }),
            ],
          });
          const current = draw;
          drawRef.current = current;
          function finish(feature: GeoJSONStoreFeatures) {
            complete(feature, ValidateNotSelfIntersecting(feature).valid);
            stopInteraction();
          }
          current.on('finish', (id, context) => {
            const feature = current.getSnapshotFeature(id);
            if (feature && context.mode === 'polygon') {
              finish(feature);
            }
          });
          current.start();
          if (saved.current) {
            current.addFeatures([saved.current]);
          }
          actions.current = {
            finish() {
              const id = saved.current?.id;
              const feature = id === undefined ? undefined : current.getSnapshotFeature(id);
              if (feature) {
                finish(feature);
              } else {
                stopInteraction();
              }
            },
            setCoordinates(text) {
              try {
                const points = text
                  .trim()
                  .split(/\r?\n/)
                  .map((line) => {
                    const parts = line.trim().split(/[\s,]+/);
                    const [longitude, latitude] = parts.map(Number);
                    if (
                      parts.length !== 2 ||
                      !Number.isFinite(longitude) ||
                      !Number.isFinite(latitude) ||
                      Math.abs(longitude!) > 180
                    ) {
                      throw new Error('Enter one longitude and latitude pair per line.');
                    }
                    return [longitude!, latitude!];
                  });
                const first = points[0]!;
                const last = points.at(-1)!;
                const ring =
                  first[0] === last[0] && first[1] === last[1] ? points : [...points, first];
                polygonRegion(ring);
                const feature: GeoJSONStoreFeatures = {
                  type: 'Feature',
                  geometry: { type: 'Polygon', coordinates: [ring] },
                  properties: { mode: 'polygon' },
                };
                if (!ValidateNotSelfIntersecting(feature).valid) {
                  throw new Error('Edit the area so its edges do not cross.');
                }
                const added = current.addFeatures([feature])[0];
                if (!added?.valid || added.id === undefined) {
                  throw new Error('The coordinates could not be added to the map.');
                }
                if (saved.current?.id !== undefined) {
                  current.removeFeatures([saved.current.id]);
                }
                finish({ ...feature, id: added.id });
                setCoordinates(null);
              } catch (error) {
                update({ error: error instanceof Error ? error.message : 'Area unavailable.' });
              }
            },
          };
          update({ available: true, mode: 'idle' });
        }
      )
      .catch(() => {
        if (!disposed) {
          update({ available: false, error: 'Area drawing is temporarily unavailable.' });
        }
      });

    return registerMapResource(map, () => {
      disposed = true;
      window.clearTimeout(restoreInspection.current);
      drawingRef.current = false;
      drawRef.current = null;
      actions.current = null;
      draw?.stop();
    });
  }, [drawingRef, mapRef, ready, stopInteraction, styleRevision]);

  function begin(mode: 'drawing' | 'editing') {
    const draw = drawRef.current;
    if (!draw) {
      return;
    }
    window.clearTimeout(restoreInspection.current);
    drawingRef.current = true;
    if (mode === 'editing' && saved.current?.id !== undefined) {
      draw.setMode('select');
      draw.selectFeature(saved.current.id);
    } else {
      draw.setMode('polygon');
    }
    update({ mode, error: undefined });
  }

  function clear() {
    drawRef.current?.clear();
    saved.current = null;
    setCoordinates(null);
    stopInteraction();
    update({ hasArea: false, footprint: null, error: undefined });
  }

  const canDraw = ready && state.available && session !== null;
  return (
    <section aria-label="Area summary" className="space-y-2 border-t border-border pt-2">
      <div className="flex flex-wrap gap-2">
        {state.mode === 'drawing' ? (
          <Button size="sm" variant="outline" onClick={clear}>
            Cancel drawing
          </Button>
        ) : state.mode === 'editing' ? (
          <Button size="sm" variant="outline" onClick={() => actions.current?.finish()}>
            Done editing
          </Button>
        ) : state.hasArea ? (
          <Button size="sm" variant="outline" disabled={!canDraw} onClick={() => begin('editing')}>
            Edit area
          </Button>
        ) : (
          <Button size="sm" variant="outline" disabled={!canDraw} onClick={() => begin('drawing')}>
            Draw area
          </Button>
        )}
        {state.hasArea ? (
          <Button size="sm" variant="ghost" onClick={clear}>
            Clear area
          </Button>
        ) : null}
        {state.mode === 'idle' && coordinates === null ? (
          <Button
            size="sm"
            variant="ghost"
            disabled={!canDraw}
            onClick={() => {
              const geometry = saved.current?.geometry;
              setCoordinates(
                geometry?.type === 'Polygon'
                  ? (geometry.coordinates[0] ?? [])
                      .slice(0, -1)
                      .map((point) => point.join(', '))
                      .join('\n')
                  : ''
              );
              update({ error: undefined });
            }}
          >
            {state.hasArea ? 'Edit coordinates' : 'Enter coordinates'}
          </Button>
        ) : null}
      </div>
      {coordinates !== null ? (
        <div className="space-y-1">
          <label htmlFor={coordinateId}>Longitude and latitude, one pair per line</label>
          <textarea
            id={coordinateId}
            className="w-full rounded border border-border bg-surface p-2 focus-visible:outline-focus"
            rows={4}
            value={coordinates}
            onChange={(event) => setCoordinates(event.target.value)}
          />
          <div className="flex gap-2">
            <Button
              size="sm"
              variant="outline"
              disabled={!canDraw}
              onClick={() => actions.current?.setCoordinates(coordinates)}
            >
              Apply coordinates
            </Button>
            <Button
              size="sm"
              variant="ghost"
              onClick={() => {
                setCoordinates(null);
                update({ error: undefined });
              }}
            >
              Cancel
            </Button>
          </div>
        </div>
      ) : null}
      {state.mode === 'drawing' ? (
        <p className="text-xs">
          Select points on the map, then select the first point or press Enter to close the area.
        </p>
      ) : null}
      {state.error ? (
        <p className="text-xs" role="status">
          {state.error}
        </p>
      ) : null}
      {state.footprint ? (
        <div className="text-xs" role="status">
          {summary.status === 'loading' ? (
            'Calculating area summary…'
          ) : summary.status === 'error' ? (
            <>
              Area summary unavailable.{' '}
              <Button size="sm" variant="ghost" onClick={onRetry}>
                Retry
              </Button>
            </>
          ) : summary.data?.valid ? (
            <dl className="grid grid-cols-[1fr_auto] gap-x-2 gap-y-1">
              {summary.data.estimated ? (
                <div className="col-span-2">Estimated from reduced-resolution data</div>
              ) : null}
              <dt>Mean suitability</dt>
              <dd>{(summary.data.sum / summary.data.valid).toFixed(3)}</dd>
              <dt>{summary.data.estimated ? 'Valid sampled cells' : 'Valid cells'}</dt>
              <dd>{summary.data.valid.toLocaleString()}</dd>
              <dt>Meet the cutoff</dt>
              <dd>{formatQualifyingShare(summary.data.qualifying, summary.data.valid)}</dd>
            </dl>
          ) : (
            'No valid cells in this area.'
          )}
        </div>
      ) : null}
    </section>
  );
};
