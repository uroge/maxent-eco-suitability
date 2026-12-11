'use client';

import { Button } from '@ecosuitability/ui';
import { Download, RotateCcw } from 'lucide-react';
import { useArtifactDownload } from './useArtifactDownload';
import { useResultManifest } from './useResultManifest';

type DownloadBundleButtonProps = {
  analysisId: string;
};

export const DownloadBundleButton: React.FC<DownloadBundleButtonProps> = ({ analysisId }) => {
  const { expired, manifest } = useResultManifest(analysisId);
  const { download, downloadingId, error } = useArtifactDownload(analysisId);
  const bundle = manifest?.artifacts.find((artifact) => artifact.kind === 'result-bundle');
  const Icon = error ? RotateCcw : Download;

  return (
    <>
      <Button
        disabled={!bundle || expired}
        loading={Boolean(bundle && downloadingId === bundle.id)}
        onClick={() => {
          if (bundle) {
            void download(bundle);
          }
        }}
        className="min-w-11"
        size="sm"
        title={error ?? (expired ? 'The results have expired.' : undefined)}
      >
        {downloadingId ? null : <Icon aria-hidden="true" size={16} />}
        <span className="sr-only md:not-sr-only">
          {error ? 'Retry bundle download' : 'Download bundle'}
        </span>
      </Button>
      {error ? (
        <span className="sr-only" role="alert">
          {error}
        </span>
      ) : null}
    </>
  );
};
