import type { AnalysisArtifact } from '@ecosuitability/contracts';
import { Button, Card, ClipboardButton, InfoHelp } from '@ecosuitability/ui';
import { Archive, Download, Loader2 } from 'lucide-react';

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

type DownloadArtifactRowProps = {
  artifact: AnalysisArtifact;
  disabled: boolean;
  downloading: boolean;
  onDownload: (artifact: AnalysisArtifact) => void;
};

export const DownloadArtifactRow: React.FC<DownloadArtifactRowProps> = ({
  artifact,
  disabled,
  downloading,
  onDownload,
}) => {
  const bundle = artifact.kind === 'result-bundle';
  return (
    <Card className="flex flex-col gap-4 p-4 sm:flex-row sm:items-center">
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          {bundle ? <Archive aria-hidden="true" size={17} /> : null}
          <p className="font-medium">{artifact.filename}</p>
        </div>
        <p className="mt-1 text-sm text-muted-foreground">{descriptions[artifact.kind]}</p>
        <p className="mt-2 text-xs text-muted-foreground">
          {bytes(artifact.size)} · SHA-256 verified
          <InfoHelp label={`SHA-256 checksum for ${artifact.filename}`}>
            A digital fingerprint of the file. You can compare it with the checksum of your download
            to verify the contents match.
          </InfoHelp>
        </p>
        <p className="mt-1 break-all font-mono text-[11px] text-muted-foreground">
          {artifact.sha256}
        </p>
      </div>
      <div className="flex shrink-0 gap-2">
        <ClipboardButton value={artifact.sha256} />
        <Button
          disabled={disabled}
          variant={bundle ? 'primary' : 'secondary'}
          onClick={() => onDownload(artifact)}
        >
          {downloading ? (
            <Loader2 className="animate-spin" aria-hidden="true" size={15} />
          ) : (
            <Download aria-hidden="true" size={15} />
          )}
          {bundle ? 'Download all' : 'Download'}
        </Button>
      </div>
    </Card>
  );
};
