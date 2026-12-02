'use client';

import { Alert } from '@ecosuitability/ui';
import { QueryStateAlert } from '../analysis/QueryStateAlert';
import { AttachedDatasetsPanel } from './AttachedDatasetsPanel';
import { DataReadinessRail } from './DataReadinessRail';
import { LocalOccurrencePreview } from './LocalOccurrencePreview';
import { useLocalOccurrencePoints } from './useLocalOccurrencePoints';
import { DatasetSelectionPanels } from './DatasetSelectionPanels';
import { ExampleDatasetFlow } from './ExampleDatasetFlow';
import { IncompleteUploadsPanel } from './IncompleteUploadsPanel';
import { SetupShell } from './SetupShell';
import { UploadTasksPanel } from './UploadTasksPanel';
import { useDataUploads } from './useDataUploads';

export const DataScreen: React.FC<{ analysisId: string; example?: boolean }> = ({
  analysisId,
  example = false,
}) => {
  const uploads = useDataUploads(analysisId);
  const { actions, derived, queries, state } = uploads;
  const localPoints = useLocalOccurrencePoints(state.format, state.occurrenceFiles);
  const hasAttachedPredictor = Boolean(
    queries.inputs.data?.inputs.datasets.some((entry) => entry.dataset.kind === 'predictor')
  );

  if (queries.inputs.isError || queries.activeUploads.isError) {
    return (
      <SetupShell
        analysisId={analysisId}
        current="data"
        title="Add analysis data"
        description="Upload occurrence records and environmental predictors."
      >
        <QueryStateAlert
          error={queries.inputs.error ?? queries.activeUploads.error}
          title="Upload state unavailable"
          onRetry={() => {
            void queries.inputs.refetch();
            void queries.activeUploads.refetch();
          }}
        />
      </SetupShell>
    );
  }

  return (
    <SetupShell
      analysisId={analysisId}
      current="data"
      title="Add your data"
      description="Add the locations where you observed the species and the environmental maps you want to use. Uploaded files are available for 48 hours."
    >
      {example ? (
        <>
          <ExampleDatasetFlow
            message={state.message}
            phase={state.phase}
            progress={derived.progress}
            onStart={actions.startExample}
          />
          <UploadTasksPanel tasks={state.tasks} onPause={actions.pause} onRetry={actions.retry} />
        </>
      ) : null}
      {!example ? (
        <>
          {state.message ? (
            <Alert className="mb-5" variant="warning">
              {state.message}
            </Alert>
          ) : null}
          <div className="flex flex-wrap items-start gap-8">
            <div className="flex min-w-0 flex-[999_1_34rem] flex-col gap-6">
              <IncompleteUploadsPanel
                uploads={queries.activeUploads.data?.uploads ?? []}
                onResume={(upload, files) => void actions.resumeServerUpload(upload, files)}
                onDiscard={(datasetId) => void actions.discardUpload(datasetId)}
              />
              <AttachedDatasetsPanel
                manifest={queries.inputs.data?.inputs}
                onReplace={(datasetId, kind, format, files) =>
                  void actions.replace(datasetId, kind, format, files)
                }
                onRemove={(datasetId) => void actions.remove(datasetId)}
              />
              <DatasetSelectionPanels
                hasOccurrence={derived.hasOccurrence}
                format={state.format}
                occurrenceFiles={state.occurrenceFiles}
                predictorFiles={state.predictorFiles}
                preparation={state.preparation}
                onFormatChange={actions.setFormat}
                onOccurrenceFilesChange={actions.setOccurrenceFiles}
                onPredictorFilesChange={actions.setPredictorFiles}
              />
              <UploadTasksPanel
                tasks={state.tasks}
                onPause={actions.pause}
                onRetry={actions.retry}
              />
            </div>
            <aside className="flex flex-[1_1_18rem] flex-col gap-4 lg:sticky lg:top-0">
              <DataReadinessRail
                busyLabel={
                  derived.starting
                    ? 'Uploading files…'
                    : derived.finishing
                      ? 'Starting profile…'
                      : undefined
                }
                hasOccurrence={derived.hasOccurrence || state.occurrenceFiles.length > 0}
                hasPredictor={hasAttachedPredictor || state.predictorFiles.length > 0}
                hasUnresolvedTasks={derived.hasUnresolvedTasks}
                loading={derived.starting || derived.finishing}
                onContinue={() => void actions.startSelected()}
                selectedFileCount={state.occurrenceFiles.length + state.predictorFiles.length}
              />
              {localPoints ? <LocalOccurrencePreview points={localPoints} /> : null}
              <p className="px-1 text-xs leading-5 text-muted-foreground">
                {localPoints
                  ? 'Previewed in your browser from the selected file. Validation confirms the final counts.'
                  : 'Point counts, duplicates and coordinate columns are confirmed in Validation.'}
              </p>
            </aside>
          </div>
        </>
      ) : null}
    </SetupShell>
  );
};
