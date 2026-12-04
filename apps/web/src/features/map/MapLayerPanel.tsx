import { useId } from 'react';
import {
  suitabilityRamps,
  type MapCapabilities,
  type SuitabilityRamp,
} from '@ecosuitability/contracts';
import {
  Alert,
  Button,
  Checkbox,
  FormField,
  InfoHelp,
  SegmentedControl,
  Slider,
} from '@ecosuitability/ui';
import { Layers3 } from 'lucide-react';
import { analysisHelp } from '../analysis/analysis-help';

const layerHelp: Record<MapCapabilities['layers'][number]['kind'], string> = {
  suitability: analysisHelp.suitability,
  threshold: analysisHelp.threshold,
  predictor: analysisHelp.predictor,
  occurrences: 'Observation locations retained after the input checks.',
  background: analysisHelp.background,
};

type MapLayerPanelProps = {
  capabilities: MapCapabilities | undefined;
  selectedBasemap: string | undefined;
  activeLayers: ReadonlySet<string>;
  opacity: number;
  terrainEnabled: boolean;
  onBasemapChange: (basemapId: string) => void;
  onLayerChange: (layerId: string, enabled: boolean) => void;
  onOpacityChange: (opacity: number) => void;
  onTerrainToggle: () => void;
  ramp: SuitabilityRamp;
  onRampChange: (ramp: SuitabilityRamp) => void;
};

const ramps = [
  { label: 'Terrain', value: 'terrain' },
  { label: 'Viridis', value: 'viridis' },
] as const satisfies readonly { label: string; value: SuitabilityRamp }[];

export const MapLayerPanel: React.FC<MapLayerPanelProps> = ({
  capabilities,
  selectedBasemap,
  activeLayers,
  opacity,
  terrainEnabled,
  onBasemapChange,
  onLayerChange,
  onOpacityChange,
  onTerrainToggle,
  ramp,
  onRampChange,
}) => {
  const basemapId = useId();
  const terrainDescriptionId = useId();

  return (
    <div>
      <h2 className="flex items-center gap-2 font-semibold">
        <Layers3 size={18} />
        Map layers
      </h2>
      <p className="mt-2 text-sm text-muted-foreground">
        Turn layers on to compare the prediction with observations or environmental conditions.
      </p>
      {capabilities?.basemaps.length ? (
        <FormField
          className="mt-5"
          htmlFor={basemapId}
          label="Basemap"
          description="Choose a background that makes the analysis layers easy to see."
          help="The basemap provides geographic context underneath the analysis layers. You can switch it at any time."
        >
          {({ describedBy }) => (
            <select
              id={basemapId}
              aria-describedby={describedBy}
              className="min-h-11 w-full rounded-lg border border-border bg-surface px-3"
              value={selectedBasemap}
              onChange={(event) => onBasemapChange(event.target.value)}
            >
              {capabilities.basemaps.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.label}
                </option>
              ))}
            </select>
          )}
        </FormField>
      ) : null}
      <div className="mt-5 space-y-4">
        {capabilities?.layers.map((layer) => (
          <div key={layer.id}>
            <div className="flex items-center">
              <label className="flex min-h-11 items-center gap-3 text-sm">
                <Checkbox
                  checked={activeLayers.has(layer.id)}
                  onCheckedChange={(checked) => onLayerChange(layer.id, checked === true)}
                />
                {layer.label}
              </label>
              <InfoHelp label={layer.label}>{layerHelp[layer.kind]}</InfoHelp>
            </div>
            {activeLayers.has(layer.id) && layer.kind === 'suitability' ? (
              <div className="ml-8 mt-1">
                <div
                  aria-hidden="true"
                  className="h-2 rounded-pill"
                  style={{
                    background: `linear-gradient(90deg, ${suitabilityRamps[ramp].join(', ')})`,
                  }}
                />
                <div className="mt-1 flex justify-between text-xs text-muted-foreground">
                  <span>Low</span>
                  <span>High</span>
                </div>
                <SegmentedControl
                  className="mt-2"
                  label="Suitability colour ramp"
                  onValueChange={onRampChange}
                  options={ramps}
                  value={ramp}
                />
              </div>
            ) : activeLayers.has(layer.id) && layer.legend.length ? (
              <ul aria-label={`${layer.label} legend`} className="ml-8 mt-1 space-y-1">
                {layer.legend.map((entry) => (
                  <li
                    className="flex items-center gap-2 text-xs text-muted-foreground"
                    key={`${entry.value}-${entry.label}`}
                  >
                    <span
                      className="size-3 rounded-sm border border-border"
                      style={{ backgroundColor: entry.color }}
                    />
                    {entry.label}
                  </li>
                ))}
              </ul>
            ) : null}
          </div>
        ))}
      </div>
      <div className="mt-6 text-xs font-medium text-muted-foreground">
        Raster opacity
        <InfoHelp label="Raster opacity">
          Lower opacity makes the environmental and suitability grids more transparent so you can
          see the map underneath.
        </InfoHelp>
      </div>
      <Slider
        className="mt-2"
        thumbLabel="Raster opacity"
        min={0}
        max={1}
        step={0.05}
        value={[opacity]}
        onValueChange={([next]) => onOpacityChange(next ?? 0)}
      />
      <h3 className="mt-6 text-sm font-medium">
        3D terrain <InfoHelp label="3D terrain">{analysisHelp.terrain}</InfoHelp>
      </h3>
      {capabilities?.terrain.available ? (
        <p className="mt-2 text-xs text-muted-foreground" id={terrainDescriptionId}>
          Enable 3D to see how the prediction follows hills and valleys. Use 2D for a flat map.
        </p>
      ) : null}
      <Alert className="mt-3" variant={capabilities?.terrain.available ? 'success' : 'information'}>
        {capabilities?.terrain.available
          ? '3D terrain is available.'
          : capabilities?.terrain.unavailableReason}
      </Alert>
      <Button
        className="mt-3 w-full"
        aria-describedby={capabilities?.terrain.available ? terrainDescriptionId : undefined}
        disabled={!capabilities?.terrain.available}
        variant="secondary"
        onClick={onTerrainToggle}
      >
        {terrainEnabled ? 'Return to 2D' : 'Enable 3D terrain'}
      </Button>
    </div>
  );
};
