import type React from 'react';
import { cn } from '../lib/cn';

type ProgressProps = React.ComponentProps<'div'> & {
  active?: boolean;
  value: number;
};

export const Progress: React.FC<ProgressProps> = ({
  active = false,
  className,
  value,
  ...props
}) => {
  const bounded = Math.min(100, Math.max(0, value));

  return (
    <div
      className={cn('h-1.5 overflow-hidden rounded-pill bg-muted', className)}
      data-state={active ? 'active' : 'idle'}
      role="progressbar"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={bounded}
      {...props}
    >
      <div
        className={cn(
          'h-full rounded-pill bg-primary transition-[width] duration-(--duration-normal)',
          active && 'progress-active'
        )}
        style={{ width: `${bounded}%` }}
      />
    </div>
  );
};
