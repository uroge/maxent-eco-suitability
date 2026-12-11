import type { AnalysisArtifact } from '@ecosuitability/contracts';
import { Archive } from 'lucide-react';

type ArtifactPreviewProps = {
  kind: AnalysisArtifact['kind'];
};

const curve = 'M4 40C30 38 46 30 62 20S96 6 124 6';

// A small picture of what each artefact contains; purely decorative.
export const ArtifactPreview: React.FC<ArtifactPreviewProps> = ({ kind }) => {
  if (kind === 'suitability-raster') {
    return (
      <span
        aria-hidden="true"
        className="block h-16 rounded-lg"
        style={{
          background:
            'linear-gradient(135deg, var(--suitability-0), var(--suitability-1) 20%, var(--suitability-2) 40%, var(--suitability-3) 60%, var(--suitability-4) 80%, var(--suitability-5))',
        }}
      />
    );
  }

  if (kind === 'suitability-threshold-raster') {
    return (
      <span aria-hidden="true" className="grid h-16 grid-cols-2 overflow-hidden rounded-lg">
        <span style={{ background: 'var(--suitability-4)' }} />
        <span className="bg-muted" />
      </span>
    );
  }

  if (kind === 'occurrences' || kind === 'background') {
    return (
      <svg
        aria-hidden="true"
        className="block h-16 w-full rounded-lg bg-muted"
        viewBox="0 0 128 48"
      >
        {[
          [18, 30],
          [34, 18],
          [52, 34],
          [70, 22],
          [88, 30],
          [104, 14],
          [116, 34],
        ].map(([x, y]) => (
          <circle
            cx={x}
            cy={y}
            fill={kind === 'occurrences' ? 'var(--map-occurrence)' : 'var(--map-background-point)'}
            key={`${x}-${y}`}
            r={3}
          />
        ))}
      </svg>
    );
  }

  if (kind === 'response-curves' || kind === 'metrics' || kind === 'variable-importance') {
    return (
      <svg
        aria-hidden="true"
        className="block h-16 w-full rounded-lg bg-muted"
        viewBox="0 0 128 48"
      >
        <path d={curve} fill="none" stroke="var(--chart-primary)" strokeWidth={2.2} />
      </svg>
    );
  }

  if (kind === 'result-bundle') {
    return (
      <span
        aria-hidden="true"
        className="flex size-16 shrink-0 items-center justify-center rounded-xl bg-selected text-selected-foreground"
      >
        <Archive size={26} />
      </span>
    );
  }

  return (
    <span
      aria-hidden="true"
      className="flex h-16 flex-col justify-center gap-1.5 rounded-lg bg-muted px-3"
    >
      {[80, 64, 72].map((width) => (
        <span
          className="h-1.5 rounded-pill bg-border-strong"
          key={width}
          style={{ width: `${width}%` }}
        />
      ))}
    </span>
  );
};
