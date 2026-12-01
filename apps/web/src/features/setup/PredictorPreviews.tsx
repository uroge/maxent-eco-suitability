'use client';

import { useState } from 'react';
import { Button } from '@ecosuitability/ui';
import { GeoTiffPreview } from './GeoTiffPreview';

type PredictorPreviewsProps = { files: File[] };

export const PredictorPreviews: React.FC<PredictorPreviewsProps> = ({ files }) => {
  const [selection, select] = useState<{ file: File; index: number } | null>(null);
  const previews = files.filter((file) => /\.tiff?$/i.test(file.name));
  if (!previews.length) {
    return null;
  }

  return (
    <div className="mt-3 space-y-2 text-sm">
      {previews.map((file, index) => {
        const expanded = selection?.file === file && selection.index === index;
        return (
          <div
            key={`${file.name}-${file.lastModified}-${index}`}
            className="rounded-lg border border-border p-2"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="truncate">{file.name}</span>
              <Button
                size="sm"
                variant="ghost"
                aria-label={`${expanded ? 'Close preview for' : 'Preview'} ${file.name}`}
                aria-expanded={expanded}
                onClick={() => select(expanded ? null : { file, index })}
              >
                {expanded ? 'Close' : 'Preview'}
              </Button>
            </div>
            {expanded ? <GeoTiffPreview file={file} /> : null}
          </div>
        );
      })}
    </div>
  );
};
