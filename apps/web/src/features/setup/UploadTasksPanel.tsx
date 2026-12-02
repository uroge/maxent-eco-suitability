'use client';

import { Card } from '@ecosuitability/ui';
import { UploadTaskRow } from './UploadTaskRow';
import type { UploadTask } from './upload-workflow-machine';

type UploadTasksPanelProps = {
  onPause: (taskId: string) => void;
  onRetry: (task: UploadTask) => void;
  tasks: UploadTask[];
};

export const UploadTasksPanel: React.FC<UploadTasksPanelProps> = ({ onPause, onRetry, tasks }) => {
  if (tasks.length === 0) {
    return null;
  }

  return (
    <Card className="p-6">
      <h2 className="text-heading-3">Upload progress</h2>
      <ul className="mt-4 space-y-5">
        {tasks.map((task) => (
          <UploadTaskRow key={task.key} onPause={onPause} onRetry={onRetry} task={task} />
        ))}
      </ul>
    </Card>
  );
};
