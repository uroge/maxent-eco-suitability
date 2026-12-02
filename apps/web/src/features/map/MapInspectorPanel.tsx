import type { MapInspection } from '@ecosuitability/contracts';
import { Alert, Button, InlinePulse } from '@ecosuitability/ui';
import { MapInspector } from './MapInspector';

type Coordinates = { longitude: number; latitude: number };

type MapInspectorPanelProps = {
  error?: string;
  inspection?: MapInspection;
  inspectionCoordinates?: Coordinates;
  loading: boolean;
  onRetry: (coordinates: Coordinates) => void;
};

export const MapInspectorPanel: React.FC<MapInspectorPanelProps> = ({
  error,
  inspection,
  inspectionCoordinates,
  loading,
  onRetry,
}) => (
  <>
    {loading ? (
      <p className="flex items-center gap-2 text-sm text-muted-foreground" role="status">
        <InlinePulse className="text-primary" />
        Inspecting point…
      </p>
    ) : (
      <MapInspector inspection={inspection} />
    )}
    {error ? (
      <Alert className="mt-3" title="Point unavailable" variant="destructive">
        {error}
        {inspectionCoordinates ? (
          <Button
            className="mt-2"
            size="sm"
            variant="secondary"
            onClick={() => onRetry(inspectionCoordinates)}
          >
            Retry
          </Button>
        ) : null}
      </Alert>
    ) : null}
  </>
);
