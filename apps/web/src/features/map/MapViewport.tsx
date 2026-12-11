'use client';

import type { ReactNode, RefObject } from 'react';
import type { MapCapabilities, MapInspection, SuitabilityRamp } from '@ecosuitability/contracts';
import {
  Alert,
  BrandedLoading,
  Button,
  Card,
  Dialog,
  DialogClose,
  DialogDescription,
  DialogTitle,
  DialogTrigger,
  IconButton,
  SheetContent,
} from '@ecosuitability/ui';
import { Crosshair, Focus, Layers3, LocateFixed, PanelRightClose, X } from 'lucide-react';
import { MapLayerPanel } from './MapLayerPanel';
import { MapLegend } from './MapLegend';
import { suitabilityLegendEntries } from './suitability-legend';
import { MapInspectorPanel } from './MapInspectorPanel';

type Coordinates = { longitude: number; latitude: number };

type MapViewportProps = {
  container: RefObject<HTMLDivElement | null>;
  coordinateOutputRef: RefObject<HTMLSpanElement | null>;
  capabilities: MapCapabilities;
  basemap?: MapCapabilities['basemaps'][number];
  selectedBasemap?: string;
  activeLayers: Set<string>;
  opacity: number;
  terrainEnabled: boolean;
  inspection?: MapInspection;
  inspectionCoordinates?: Coordinates;
  inspectorOpen: boolean;
  mapLoading: boolean;
  mapError?: string;
  mapWarning?: string;
  inspectionLoading: boolean;
  inspectionError?: string;
  onBasemapChange: (basemapId: string) => void;
  onLayerChange: (layerId: string, enabled: boolean) => void;
  onOpacityChange: (opacity: number) => void;
  onTerrainToggle: () => void;
  onInspectorOpenChange: (open: boolean) => void;
  onInspectRetry: (coordinates: Coordinates) => void;
  onReset: (resetBearing: boolean) => void;
  exploration?: ReactNode;
  threshold?: number;
  ramp: SuitabilityRamp;
  onRampChange: (ramp: SuitabilityRamp) => void;
};

export const MapViewport: React.FC<MapViewportProps> = ({
  container,
  coordinateOutputRef,
  capabilities,
  basemap,
  selectedBasemap,
  activeLayers,
  opacity,
  terrainEnabled,
  inspection,
  inspectionCoordinates,
  inspectorOpen,
  mapLoading,
  mapError,
  mapWarning,
  inspectionLoading,
  inspectionError,
  onBasemapChange,
  onLayerChange,
  onOpacityChange,
  onTerrainToggle,
  onInspectorOpenChange,
  onInspectRetry,
  onReset,
  exploration,
  threshold,
  ramp,
  onRampChange,
}) => {
  const suitabilityLegend = capabilities.layers.some(
    (layer) => layer.kind === 'suitability' && activeLayers.has(layer.id)
  )
    ? suitabilityLegendEntries(ramp)
    : undefined;

  return (
    <div className="relative isolate h-full min-h-[65vh] overflow-hidden bg-muted">
      <div ref={container} className="absolute inset-0 z-0 h-full w-full" />
      {mapLoading ? (
        <div className="absolute inset-0 z-30 grid place-items-center bg-surface/80">
          <BrandedLoading label="Loading map layers…" />
        </div>
      ) : null}
      <div className="pointer-events-none absolute bottom-24 left-3 top-3 z-10 flex w-[min(18rem,calc(100%-5rem))] flex-col gap-3">
        <Card
          aria-label="Map layers panel"
          className="pointer-events-auto hidden max-h-[45%] overflow-y-auto p-5 lg:block"
          variant="floating"
        >
          <MapLayerPanel
            capabilities={capabilities}
            selectedBasemap={selectedBasemap}
            activeLayers={activeLayers}
            opacity={opacity}
            terrainEnabled={terrainEnabled}
            onBasemapChange={onBasemapChange}
            onLayerChange={onLayerChange}
            onOpacityChange={onOpacityChange}
            onTerrainToggle={onTerrainToggle}
            ramp={ramp}
            onRampChange={onRampChange}
          />
        </Card>
        <div className="flex gap-2 lg:hidden">
          <Dialog>
            <DialogTrigger asChild>
              <Button className="pointer-events-auto" size="sm" variant="floating">
                <Layers3 aria-hidden="true" size={16} />
                Layers
              </Button>
            </DialogTrigger>
            <SheetContent side="bottom">
              <DialogTitle className="sr-only">Map layers</DialogTitle>
              <DialogDescription className="sr-only">
                Select basemap, layers, opacity, and terrain.
              </DialogDescription>
              <DialogClose asChild>
                <IconButton className="absolute right-3 top-3" label="Close layers">
                  <X aria-hidden="true" size={18} />
                </IconButton>
              </DialogClose>
              <MapLayerPanel
                capabilities={capabilities}
                selectedBasemap={selectedBasemap}
                activeLayers={activeLayers}
                opacity={opacity}
                terrainEnabled={terrainEnabled}
                onBasemapChange={onBasemapChange}
                onLayerChange={onLayerChange}
                onOpacityChange={onOpacityChange}
                onTerrainToggle={onTerrainToggle}
                ramp={ramp}
                onRampChange={onRampChange}
              />
            </SheetContent>
          </Dialog>
          <Dialog open={inspectorOpen} onOpenChange={onInspectorOpenChange}>
            <DialogTrigger asChild>
              <Button className="pointer-events-auto" size="sm" variant="floating">
                <PanelRightClose aria-hidden="true" size={16} />
                Inspect
              </Button>
            </DialogTrigger>
            <SheetContent side="bottom">
              <DialogTitle className="sr-only">Point inspector</DialogTitle>
              <DialogDescription className="sr-only">
                Values sampled at the selected coordinate.
              </DialogDescription>
              <DialogClose asChild>
                <IconButton className="absolute right-3 top-3" label="Close inspector">
                  <X aria-hidden="true" size={18} />
                </IconButton>
              </DialogClose>
              <MapInspectorPanel
                error={inspectionError}
                inspection={inspection}
                inspectionCoordinates={inspectionCoordinates}
                loading={inspectionLoading}
                onRetry={onInspectRetry}
              />
            </SheetContent>
          </Dialog>
        </div>
        {exploration}
      </div>
      {/* Sits below MapLibre's own zoom and compass control in the top-right corner. */}
      <div className="absolute right-2.5 top-40 z-10 flex flex-col items-end gap-3">
        <Card className="flex flex-col overflow-hidden rounded-xl" variant="floating">
          <IconButton label="Fit analysis extent" onClick={() => onReset(false)}>
            <Focus aria-hidden="true" size={17} />
          </IconButton>
          <span aria-hidden="true" className="mx-2 h-px bg-border" />
          <IconButton label="Reset map view" onClick={() => onReset(true)}>
            <LocateFixed aria-hidden="true" size={17} />
          </IconButton>
        </Card>
      </div>
      {inspection || inspectionLoading || inspectionError ? (
        <Card
          aria-label="Selected point"
          className="absolute right-16 top-3 z-10 hidden max-h-[calc(100%-7rem)] w-72 overflow-y-auto p-5 lg:block"
          variant="floating"
        >
          <MapInspectorPanel
            error={inspectionError}
            inspection={inspection}
            inspectionCoordinates={inspectionCoordinates}
            loading={inspectionLoading}
            onRetry={onInspectRetry}
          />
        </Card>
      ) : null}
      {mapError ? (
        <Alert
          className="absolute left-3 right-3 top-16 z-20 lg:left-80 lg:right-96"
          variant="destructive"
        >
          {mapError}
          <Button
            className="mt-2"
            size="sm"
            variant="secondary"
            onClick={() => window.location.reload()}
          >
            Retry map
          </Button>
        </Alert>
      ) : null}
      {mapWarning ? (
        <Alert className="absolute bottom-24 right-3 z-20 max-w-sm" variant="warning">
          {mapWarning}
          <Button
            className="mt-2"
            size="sm"
            variant="secondary"
            onClick={() => window.location.reload()}
          >
            Retry map
          </Button>
        </Alert>
      ) : null}
      <div className="pointer-events-none absolute bottom-[max(0.75rem,env(safe-area-inset-bottom))] left-3 right-3 z-10 flex flex-wrap items-end justify-between gap-2">
        {suitabilityLegend?.length ? (
          <MapLegend
            className="pointer-events-auto"
            legend={suitabilityLegend}
            threshold={threshold}
          />
        ) : (
          <span />
        )}
        <div className="flex max-w-full flex-col items-end gap-1">
          <Card
            className="flex items-center gap-1.5 rounded-xl px-3 py-1.5 font-mono text-xs text-muted-foreground"
            variant="floating"
          >
            <Crosshair aria-hidden="true" size={12} />
            <span ref={coordinateOutputRef}>Select the map to inspect a pixel</span>
          </Card>
          {basemap ? (
            <div className="pointer-events-auto max-w-[min(28rem,100%)] rounded-lg bg-surface/90 px-2 py-0.5 text-right text-xs text-muted-foreground">
              {basemap.attribution}
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
};
