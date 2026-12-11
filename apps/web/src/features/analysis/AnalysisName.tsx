'use client';

import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  analysisConfigurationResponseSchema,
  analysisResponseSchema,
} from '@ecosuitability/contracts';
import { cn } from '@ecosuitability/ui';
import { Pencil } from 'lucide-react';
import { useState } from 'react';
import { responseError } from '@/lib/api-error';
import { analysisKeys, useAnalysisApi } from './api';
import { useAnalysis } from './useAnalysis';

type AnalysisNameProps = {
  analysisId: string;
  className?: string;
};

type SpeciesLabelProps = {
  name: string;
  species: string | undefined;
};

// Sets the species part of a name in italic, as binomials are written.
const SpeciesLabel: React.FC<SpeciesLabelProps> = ({ name, species }) => {
  if (!species || !name.startsWith(species)) {
    return name;
  }

  return (
    <>
      <em>{species}</em>
      {name.slice(species.length)}
    </>
  );
};

export const AnalysisName: React.FC<AnalysisNameProps> = ({ analysisId, className }) => {
  const api = useAnalysisApi();
  const queryClient = useQueryClient();
  const analysis = useAnalysis(analysisId);
  // The configured species name is the fallback label for unnamed analyses.
  const configuration = useQuery({
    queryKey: analysisKeys.configuration(analysisId),
    queryFn: () =>
      api.json(`/v1/analyses/${analysisId}/configuration`, analysisConfigurationResponseSchema),
    staleTime: 60_000,
  });
  const species = configuration.data?.configuration?.speciesName;
  const name = analysis.data?.analysis.displayName ?? null;
  const shownName = name ?? species ?? null;
  const [draft, setDraft] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string>();

  const commit = async (value: string): Promise<void> => {
    const displayName = value.trim();
    setDraft(null);

    if (!displayName || displayName === name) {
      return;
    }

    setSaving(true);
    setError(undefined);
    try {
      const response = await api.request(`/v1/analyses/${analysisId}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          // A fresh key per attempt, so returning to an earlier name is never replayed.
          'Idempotency-Key': `rename-${crypto.randomUUID()}`,
        },
        body: JSON.stringify({ displayName }),
      });
      if (!response.ok) {
        throw await responseError(response);
      }
      queryClient.setQueryData(
        analysisKeys.analysis(analysisId),
        analysisResponseSchema.parse(await response.json())
      );
      void queryClient.invalidateQueries({
        predicate: (query) =>
          query.queryKey[0] === 'analysis' &&
          query.queryKey[1] === analysisId &&
          query.queryKey.length > 2,
      });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'The name could not be saved.');
      setDraft(displayName);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className={cn('flex min-w-0 flex-col', className)}>
      {draft === null ? (
        <button
          className="group -mx-2 inline-flex min-h-11 min-w-0 items-center gap-2 rounded-lg px-2 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
          disabled={saving}
          onClick={() => setDraft(shownName ?? '')}
          type="button"
        >
          <span
            className={cn(
              'truncate font-serif text-lg font-medium tracking-tight',
              !shownName && 'text-muted-foreground'
            )}
          >
            {shownName ? <SpeciesLabel name={shownName} species={species} /> : 'Name this analysis'}
          </span>
          <Pencil
            aria-hidden="true"
            className="shrink-0 text-muted-foreground opacity-60 transition-opacity group-hover:opacity-100"
            size={14}
          />
        </button>
      ) : (
        <input
          aria-describedby={error ? `${analysisId}-name-error` : undefined}
          aria-invalid={error ? true : undefined}
          aria-label="Analysis name"
          autoFocus
          className="min-h-11 w-full max-w-sm rounded-lg border border-focus bg-surface px-2 font-serif text-lg font-medium tracking-tight outline-none ring-3 ring-focus/30"
          maxLength={120}
          onBlur={(event) => void commit(event.target.value)}
          onChange={(event) => setDraft(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter') {
              event.preventDefault();
              void commit(event.currentTarget.value);
            }

            if (event.key === 'Escape') {
              setDraft(null);
              setError(undefined);
            }
          }}
          placeholder="e.g. Lynx lynx — Carpathians"
          value={draft}
        />
      )}
      {error ? (
        <p
          className="text-xs font-medium text-destructive"
          id={`${analysisId}-name-error`}
          role="alert"
        >
          {error}
        </p>
      ) : null}
    </div>
  );
};
