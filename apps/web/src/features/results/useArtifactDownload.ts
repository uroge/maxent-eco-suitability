'use client';

import { useState } from 'react';
import {
  analysisArtifactDownloadResponseSchema,
  type AnalysisArtifact,
} from '@ecosuitability/contracts';
import { useAnalysisApi } from '../analysis/api';

/** Requests a signed URL for a result artifact and starts the browser download. */
export const useArtifactDownload = (analysisId: string) => {
  const api = useAnalysisApi();
  const [downloadingId, setDownloadingId] = useState<string>();
  const [error, setError] = useState<string>();

  const download = async (artifact: AnalysisArtifact): Promise<void> => {
    setDownloadingId(artifact.id);
    setError(undefined);
    try {
      const response = await api.json(
        `/v1/analyses/${analysisId}/results/${artifact.id}/download`,
        analysisArtifactDownloadResponseSchema,
        { method: 'POST' }
      );
      const anchor = document.createElement('a');
      anchor.href = response.downloadUrl;
      anchor.rel = 'noopener';
      anchor.click();
    } catch {
      setError(
        'The signed download link could not be created. Retry while the result is available.'
      );
    } finally {
      setDownloadingId(undefined);
    }
  };

  return { download, downloadingId, error };
};
