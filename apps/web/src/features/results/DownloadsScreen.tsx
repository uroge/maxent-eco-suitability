'use client';

import { Alert, Card, Skeleton, InfoHelp } from '@ecosuitability/ui';
import { analysisHelp } from '../analysis/analysis-help';
import { DownloadArtifactRow } from './DownloadArtifactRow';
import { useResultManifest } from './useResultManifest';
import { useArtifactDownload } from './useArtifactDownload';
import { QueryStateAlert } from '../analysis/QueryStateAlert';

export const DownloadsScreen: React.FC<{ analysisId: string }> = ({ analysisId }) => {
  const { download, downloadingId, error: downloadError } = useArtifactDownload(analysisId);
  const { expired, manifest, result } = useResultManifest(analysisId);
  return (
    <div className="mx-auto max-w-6xl px-5 py-8 sm:px-8 sm:py-10">
      <p className="text-label uppercase text-eyebrow">Downloads</p>
      <h1 className="mt-2 font-serif text-heading-2 font-normal sm:text-heading-1">
        Take the results with you
      </h1>
      <p className="mt-2 text-body text-muted-foreground">
        GIS-ready maps, model scores and run details, each verified with a SHA-256 checksum.
      </p>
      {result.isPending ? <Skeleton className="mt-6 h-80 w-full" /> : null}
      {result.isError ? (
        <div className="mt-6">
          <QueryStateAlert
            error={result.error}
            title="Result manifest unavailable"
            onRetry={() => void result.refetch()}
          />
        </div>
      ) : null}
      {manifest ? (
        <>
          <Alert
            className="mt-6"
            title={expired ? 'Results expired' : 'Temporary results'}
            variant={expired ? 'destructive' : 'warning'}
          >
            {expired
              ? 'These temporary artifacts have expired and can no longer be downloaded.'
              : `Download required files before ${new Date(
                  manifest.resultExpiresAt
                ).toLocaleString()}. A fresh short-lived signed link is created for every download.`}
          </Alert>
          {downloadError ? (
            <Alert className="mt-4" title="Download not started" variant="destructive">
              {downloadError}
            </Alert>
          ) : null}
          <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {[...manifest.artifacts]
              .sort(
                (a, b) => Number(b.kind === 'result-bundle') - Number(a.kind === 'result-bundle')
              )
              .map((artifact) => (
                <div
                  className={
                    artifact.kind === 'result-bundle' ? 'sm:col-span-2 lg:col-span-3' : undefined
                  }
                  key={artifact.id}
                >
                  <DownloadArtifactRow
                    artifact={artifact}
                    disabled={expired || Boolean(downloadingId)}
                    downloading={downloadingId === artifact.id}
                    expired={expired}
                    onDownload={download}
                  />
                </div>
              ))}
          </div>
          <Card className="mt-6 p-6">
            <h2 className="text-heading-3">
              Reproducibility{' '}
              <InfoHelp label="Reproducibility">
                These details record the inputs and settings used for this analysis so you can
                identify or repeat the run.
              </InfoHelp>
            </h2>
            <dl className="mt-4 grid gap-4 text-sm sm:grid-cols-2 lg:grid-cols-3">
              <div>
                <dt className="text-muted-foreground">
                  Input revision{' '}
                  <InfoHelp label="Input revision">{analysisHelp.inputRevision}</InfoHelp>
                </dt>
                <dd className="font-mono">{manifest.reproducibility.inputRevision}</dd>
              </div>
              <div>
                <dt className="text-muted-foreground">
                  Configuration revision{' '}
                  <InfoHelp label="Configuration revision">
                    {analysisHelp.configurationRevision}
                  </InfoHelp>
                </dt>
                <dd className="font-mono">{manifest.reproducibility.configurationRevision}</dd>
              </div>
              <div>
                <dt className="text-muted-foreground">
                  Random seed <InfoHelp label="Random seed">{analysisHelp.seed}</InfoHelp>
                </dt>
                <dd className="font-mono">{manifest.reproducibility.seed}</dd>
              </div>
              <div className="sm:col-span-2 lg:col-span-3">
                <dt className="text-muted-foreground">
                  Input fingerprint{' '}
                  <InfoHelp label="Input fingerprint">{analysisHelp.inputFingerprint}</InfoHelp>
                </dt>
                <dd className="break-all font-mono text-xs">
                  {manifest.reproducibility.inputFingerprint}
                </dd>
              </div>
              <div className="sm:col-span-2 lg:col-span-3">
                <dt className="text-muted-foreground">
                  Configuration fingerprint{' '}
                  <InfoHelp label="Configuration fingerprint">
                    {analysisHelp.configurationFingerprint}
                  </InfoHelp>
                </dt>
                <dd className="break-all font-mono text-xs">
                  {manifest.reproducibility.configurationFingerprint}
                </dd>
              </div>
            </dl>
            <p className="mt-4 text-xs text-muted-foreground">
              The ZIP contains the nine scientific files and a non-recursive bundle-manifest.json
              with these values and every artifact checksum.
            </p>
          </Card>
        </>
      ) : null}
    </div>
  );
};
