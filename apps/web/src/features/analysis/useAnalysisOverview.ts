'use client';

import { useQuery } from '@tanstack/react-query';
import { analysisResultOverviewResponseSchema } from '@ecosuitability/contracts';
import { analysisKeys, useAnalysisApi } from './api';

/** The published result overview, shared by every view that needs its metrics. */
export const useAnalysisOverview = (analysisId: string) => {
  const api = useAnalysisApi();

  return useQuery({
    queryKey: analysisKeys.overview(analysisId),
    queryFn: ({ signal }) =>
      api.json(
        `/v1/analyses/${analysisId}/results/overview`,
        analysisResultOverviewResponseSchema,
        { signal }
      ),
  });
};
