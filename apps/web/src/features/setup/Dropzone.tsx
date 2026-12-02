'use client';

import { cn } from '@ecosuitability/ui';
import { UploadCloud } from 'lucide-react';
import { useRef, useState } from 'react';

type DropzoneProps = {
  accept: string;
  files: File[];
  hint: string;
  label: string;
  multiple?: boolean;
  onFilesChange: (files: File[]) => void;
};

const matchesAccept = (file: File, accept: string): boolean => {
  const name = file.name.toLowerCase();

  return accept
    .split(',')
    .map((entry) => entry.trim().toLowerCase())
    .some((entry) =>
      entry.startsWith('.') ? name.endsWith(entry) : entry.length > 0 && file.type === entry
    );
};

const formatSize = (bytes: number): string => {
  if (bytes >= 1024 ** 3) {
    return `${(bytes / 1024 ** 3).toFixed(1)} GB`;
  }

  if (bytes >= 1024 ** 2) {
    return `${(bytes / 1024 ** 2).toFixed(1)} MB`;
  }

  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
};

export const Dropzone: React.FC<DropzoneProps> = ({
  accept,
  files,
  hint,
  label,
  multiple = false,
  onFilesChange,
}) => {
  const [dragging, setDragging] = useState(false);
  const [rejected, setRejected] = useState<string[]>([]);
  // Counts nested dragenter/dragleave pairs so moving over child elements does not flicker.
  const dragDepth = useRef(0);

  const acceptFiles = (incoming: File[]): void => {
    const accepted = incoming.filter((file) => matchesAccept(file, accept));
    setRejected(incoming.filter((file) => !matchesAccept(file, accept)).map((file) => file.name));

    if (accepted.length > 0) {
      onFilesChange(multiple ? accepted : accepted.slice(0, 1));
    }
  };

  return (
    <div>
      <label
        className={cn(
          'flex min-h-28 cursor-pointer flex-col items-center justify-center gap-1.5 rounded-xl border-2 border-dashed bg-background p-5 text-center text-sm transition-colors focus-within:ring-2 focus-within:ring-focus hover:border-primary/60',
          dragging ? 'border-primary bg-selected' : 'border-border-strong',
          rejected.length > 0 && 'border-destructive'
        )}
        data-state={dragging ? 'drag-over' : 'idle'}
        onDragEnter={() => {
          dragDepth.current += 1;
          setDragging(true);
        }}
        onDragLeave={() => {
          dragDepth.current = Math.max(0, dragDepth.current - 1);
          setDragging(dragDepth.current > 0);
        }}
        onDragOver={(event) => {
          event.preventDefault();
          setDragging(true);
        }}
        onDrop={(event) => {
          event.preventDefault();
          dragDepth.current = 0;
          setDragging(false);
          acceptFiles(Array.from(event.dataTransfer.files));
        }}
      >
        <UploadCloud aria-hidden="true" className="text-primary" size={22} />
        <span className="font-medium">
          <span>{label}</span>{' '}
          <span className="font-normal text-muted-foreground">or drop here</span>
        </span>
        <span className="text-xs text-muted-foreground">{hint}</span>
        <input
          accept={accept}
          className="sr-only"
          multiple={multiple}
          onChange={(event) => {
            acceptFiles(Array.from(event.target.files ?? []));
            event.target.value = '';
          }}
          type="file"
        />
      </label>
      {rejected.length > 0 ? (
        <p className="mt-2 text-xs font-medium text-destructive" role="alert">
          {rejected.join(', ')} {rejected.length === 1 ? 'is' : 'are'} not an accepted file type.
        </p>
      ) : null}
      {files.length > 0 ? (
        <ul aria-label="Selected files" className="mt-3 flex flex-wrap gap-2">
          {files.map((file) => (
            <li
              className="rounded-pill bg-muted px-2.5 py-1 font-mono text-xs text-foreground"
              key={`${file.name}-${file.size}`}
            >
              <span>{file.name}</span>{' '}
              <span className="text-muted-foreground">{formatSize(file.size)}</span>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
};
