'use client';

import { Check, Copy } from 'lucide-react';
import { useState } from 'react';

type AnalysisIdChipProps = {
  analysisId: string;
};

export const AnalysisIdChip: React.FC<AnalysisIdChipProps> = ({ analysisId }) => {
  const [copied, setCopied] = useState(false);

  return (
    <button
      aria-label={`Copy analysis ID ${analysisId}`}
      className="inline-flex min-h-11 max-w-48 items-center gap-1.5 rounded-lg border border-border px-2.5 font-mono text-xs text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
      onClick={() => {
        navigator.clipboard.writeText(analysisId).then(
          () => {
            setCopied(true);
            window.setTimeout(() => setCopied(false), 1600);
          },
          () => setCopied(false)
        );
      }}
      title="Copy analysis ID"
      type="button"
    >
      <span className="truncate">{analysisId}</span>
      {copied ? <Check aria-hidden="true" size={13} /> : <Copy aria-hidden="true" size={13} />}
    </button>
  );
};
