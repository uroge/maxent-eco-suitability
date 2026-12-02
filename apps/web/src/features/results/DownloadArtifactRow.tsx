import type { AnalysisArtifact } from '@ecosuitability/contracts';
import {
  Badge,
  Button,
  Card,
  ClipboardButton,
  InfoHelp,
  InlinePulse,
  cn,
} from '@ecosuitability/ui';
import { Download } from 'lucide-react';
import { ArtifactPreview } from './ArtifactPreview';

const descriptions: Record<AnalysisArtifact['kind'], string> = {
  'execution-summary': 'Input checks, run details, and settings used to reproduce the analysis.',
  metrics: 'Model test scores and the data behind the evaluation charts.',
  'variable-importance': 'How much the model relied on each environmental layer.',
  'response-curves':
    'How the model score changes across the values of each environmental variable.',
  'suitability-raster': 'GeoTIFF for mapping the full range of suitability scores.',
  'suitability-threshold-raster': 'GeoTIFF for mapping which cells met the suitability cutoff.',
  occurrences: 'GeoJSON map of the observations used in the model.',
  background: 'GeoJSON map of the locations sampled for comparison.',
  'run-log': 'A record of each processing step.',
  'result-bundle': 'Download all nine result files and their verification details together.',
};

const bytes = (value: number): string => {
  if (value < 1024) {
    return `${value} B`;
  }

  if (value < 1024 * 1024) {
    return `${(value / 1024).toFixed(1)} KB`;
  }

  return `${(value / 1024 / 1024).toFixed(1)} MB`;
};

const fileExtensionLabel = (filename: string): string => {
  const extension = filename.includes('.') ? filename.split('.').pop() : undefined;

  return extension ? extension.toUpperCase() : 'FILE';
};

type DownloadArtifactRowProps = {
  artifact: AnalysisArtifact;
  disabled: boolean;
  downloading: boolean;
  expired?: boolean;
  onDownload: (artifact: AnalysisArtifact) => void;
};

export const DownloadArtifactRow: React.FC<DownloadArtifactRowProps> = ({
  artifact,
  disabled,
  downloading,
  expired = false,
  onDownload,
}) => {
  const bundle = artifact.kind === 'result-bundle';

  return (
    <Card
      className={cn(
        'flex h-full gap-4 p-5',
        bundle ? 'flex-col sm:flex-row sm:items-center' : 'flex-col'
      )}
    >
      <div className={cn(expired && 'opacity-50 grayscale')}>
        <ArtifactPreview kind={artifact.kind} />
      </div>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className={cn('break-all font-mono font-medium', bundle ? 'text-base' : 'text-sm')}>
            {artifact.filename}
          </p>
          <span className="flex gap-1.5">
            {expired ? <Badge variant="error">Expired</Badge> : null}
            {bundle ? (
              <Badge dot variant="success">
                Verified
              </Badge>
            ) : null}
            <Badge>{fileExtensionLabel(artifact.filename)}</Badge>
          </span>
        </div>
        <p className="mt-1 text-sm text-muted-foreground">{descriptions[artifact.kind]}</p>
        <p className="mt-2 flex items-center gap-1 text-xs text-muted-foreground">
          <span className="font-mono">{bytes(artifact.size)}</span> · SHA-256 verified
          <InfoHelp label={`SHA-256 checksum for ${artifact.filename}`}>
            A digital fingerprint of the file. You can compare it with the checksum of your download
            to verify the contents match.
          </InfoHelp>
        </p>
        <p className="mt-1 break-all font-mono text-data text-muted-foreground">
          {artifact.sha256}
        </p>
      </div>
      <div className={cn('flex shrink-0 gap-2', bundle ? 'sm:flex-col' : 'flex-wrap')}>
        <Button
          aria-label={bundle ? undefined : `Download ${artifact.filename}`}
          disabled={disabled}
          size={bundle ? 'lg' : 'md'}
          variant={bundle ? 'primary' : 'secondary'}
          onClick={() => onDownload(artifact)}
        >
          {downloading ? <InlinePulse /> : <Download aria-hidden="true" size={15} />}
          {bundle ? 'Download all' : 'Download'}
        </Button>
        <ClipboardButton
          label={`Copy SHA-256 checksum for ${artifact.filename}`}
          value={artifact.sha256}
        />
      </div>
    </Card>
  );
};
