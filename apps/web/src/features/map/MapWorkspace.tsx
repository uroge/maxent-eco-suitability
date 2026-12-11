'use client';

import { useRef } from 'react';
import { useAuth } from '@clerk/nextjs';
import type { MapCapabilities } from '@ecosuitability/contracts';
import { useAnalysisOverview } from '../analysis/useAnalysisOverview';
import { MapExploration } from './MapExploration';
import { MapViewport } from './MapViewport';
import { useAuthenticatedMapRuntime } from './useAuthenticatedMapRuntime';
import { useMapControls } from './useMapControls';
import { useMapInspection } from './useMapInspection';

type MapWorkspaceProps = {
  analysisId: string;
  capabilities: MapCapabilities;
};

export const MapWorkspace: React.FC<MapWorkspaceProps> = ({ analysisId, capabilities }) => {
  const { getToken } = useAuth();
  // The published cutoff marks the legend; the exploration panel shares this query.
  const overview = useAnalysisOverview(analysisId);
  const mapRef = useRef<import('maplibre-gl').Map | null>(null);
  const drawingRef = useRef(false);
  const controls = useMapControls(mapRef, capabilities);
  const inspection = useMapInspection(analysisId);
  const runtime = useAuthenticatedMapRuntime({
    analysisId,
    capabilities,
    mapRef,
    activeLayersRef: controls.activeLayersRef,
    opacityRef: controls.opacityRef,
    rampRef: controls.rampRef,
    terrainRef: controls.terrainRef,
    basemap: controls.basemap,
    fitPadding: 30,
    getToken,
    inspection: true,
    interactive: true,
    navigationControls: true,
    onInspect: (coordinates) => {
      if (!drawingRef.current) {
        inspection.inspect(coordinates);
      }
    },
  });

  return (
    <MapViewport
      exploration={
        <MapExploration
          key={analysisId}
          analysisId={analysisId}
          bounds={capabilities.bounds}
          mapRef={mapRef}
          drawingRef={drawingRef}
          ready={runtime.state.status === 'ready'}
          styleRevision={runtime.state.styleRevision}
        />
      }
      container={runtime.containerRef}
      coordinateOutputRef={runtime.coordinateOutputRef}
      capabilities={capabilities}
      basemap={controls.basemap}
      selectedBasemap={controls.state.selectedBasemap}
      activeLayers={controls.state.activeLayers}
      opacity={controls.state.opacity}
      terrainEnabled={controls.state.terrainEnabled}
      inspection={inspection.state.inspection}
      inspectionCoordinates={inspection.state.coordinates}
      inspectorOpen={inspection.state.inspectorOpen}
      mapLoading={runtime.state.status === 'loading'}
      mapError={runtime.state.error}
      mapWarning={runtime.state.warning}
      inspectionLoading={inspection.state.status === 'loading'}
      inspectionError={inspection.state.error}
      onBasemapChange={controls.setBasemap}
      onLayerChange={controls.setLayer}
      onOpacityChange={controls.setOpacity}
      onTerrainToggle={controls.toggleTerrain}
      onInspectorOpenChange={inspection.setInspectorOpen}
      onInspectRetry={inspection.inspect}
      onReset={controls.reset}
      threshold={overview.data?.overview.metrics.threshold.threshold}
      ramp={controls.state.ramp}
      onRampChange={controls.setRamp}
    />
  );
};
