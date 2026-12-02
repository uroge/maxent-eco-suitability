'use client';

import type { AnalysisInputManifestResponse, UploadDatasetFormat } from '@ecosuitability/contracts';
import { Badge, Button, Card } from '@ecosuitability/ui';
import { FileText, Layers, Trash2 } from 'lucide-react';
import { formatAccept } from './data-upload-model';

type AttachedDatasetsPanelProps = {
  manifest?: AnalysisInputManifestResponse['inputs'];
  onRemove: (datasetId: string) => void;
  onReplace: (
    datasetId: string,
    kind: 'occurrence' | 'predictor',
    format: UploadDatasetFormat,
    files: File[]
  ) => void;
};

export const AttachedDatasetsPanel: React.FC<AttachedDatasetsPanelProps> = ({
  manifest,
  onRemove,
  onReplace,
}) => {
  if (!manifest?.datasets.length) {
    return null;
  }

  const predictorSubsets = manifest.datasets.some(
    ({ dataset, files }) => dataset.kind === 'predictor' && files.some((file) => file.derivation)
  );

  return (
    <Card className="overflow-hidden">
      <div className="border-b border-border px-6 py-4">
        <h2 className="text-heading-3">Attached datasets</h2>
      </div>
      <ul className="divide-y divide-border">
        {manifest.datasets.map(({ dataset, files }) => {
          const Icon = dataset.kind === 'occurrence' ? FileText : Layers;

          return (
            <li
              className="flex flex-col gap-3 px-6 py-4 sm:flex-row sm:items-center"
              key={dataset.id}
            >
              <span
                aria-hidden="true"
                className="inline-flex size-11 shrink-0 items-center justify-center rounded-xl bg-selected text-selected-foreground"
              >
                <Icon size={19} />
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate font-mono text-sm font-medium">
                  {files.map((file) => file.originalName).join(', ')}
                </p>
                <p className="mt-1 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                  <Badge dot variant="success">
                    {dataset.kind === 'occurrence' ? 'Occurrences' : 'Predictor'}
                  </Badge>
                  <span className="uppercase">{dataset.format}</span>
                </p>
                {dataset.kind === 'occurrence' && predictorSubsets ? (
                  <p className="mt-2 max-w-prose text-xs text-muted-foreground">
                    The predictors were uploaded only around these occurrences. If a replacement
                    lies elsewhere, preflight asks for the original predictor files.
                  </p>
                ) : null}
              </div>
              <div className="flex shrink-0 flex-wrap gap-2">
                <Button
                  asChild
                  className="cursor-pointer focus-within:ring-2 focus-within:ring-focus"
                  size="sm"
                  variant="outline"
                >
                  <label>
                    Replace
                    <input
                      accept={formatAccept(dataset.format)}
                      className="sr-only"
                      multiple={dataset.format === 'shapefile'}
                      type="file"
                      onChange={(event) => {
                        onReplace(
                          dataset.id,
                          dataset.kind,
                          dataset.format,
                          Array.from(event.target.files ?? [])
                        );
                        event.target.value = '';
                      }}
                    />
                  </label>
                </Button>
                <Button size="sm" variant="ghost" onClick={() => onRemove(dataset.id)}>
                  <Trash2 aria-hidden="true" size={15} />
                  Remove
                </Button>
              </div>
            </li>
          );
        })}
      </ul>
    </Card>
  );
};
