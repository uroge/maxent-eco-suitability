'use client';

import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { analysisResultManifestResponseSchema } from '@ecosuitability/contracts';
import { analysisKeys, useAnalysisApi } from '../analysis/api';

/** The verified result manifest, with an expiry flag that flips when the retention ends. */
export const useResultManifest = (analysisId: string) => {
  const api = useAnalysisApi();
  const result = useQuery({
    queryKey: analysisKeys.results(analysisId),
    queryFn: () =>
      api.json(`/v1/analyses/${analysisId}/results`, analysisResultManifestResponseSchema),
  });
  const manifest = result.data?.result;
  const [expiryReached, setExpiryReached] = useState(false);

  useEffect(() => {
    if (!manifest) {
      return;
    }

    const delay = Math.min(
      2_147_483_647,
      Math.max(0, new Date(manifest.resultExpiresAt).getTime() - Date.now())
    );
    const timeout = window.setTimeout(() => setExpiryReached(true), delay);

    return () => window.clearTimeout(timeout);
  }, [manifest]);

  const expired = manifest
    ? expiryReached || new Date(manifest.resultExpiresAt).getTime() <= result.dataUpdatedAt
    : false;

  return { expired, manifest, result };
};
