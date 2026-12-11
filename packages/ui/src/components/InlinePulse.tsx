import type React from 'react';
import { cn } from '../lib/cn';
import { brandGeometry, brandViewBox } from './brand-geometry';

type InlinePulseProps = React.ComponentPropsWithoutRef<'svg'>;

export const InlinePulse: React.FC<InlinePulseProps> = ({ className, ...props }) => {
  const { point, strokeWidth, strokes } = brandGeometry.favicon;

  return (
    <svg
      aria-hidden="true"
      className={cn('brand-pulse size-4 shrink-0', className)}
      data-slot="inline-pulse"
      fill="none"
      viewBox={brandViewBox}
      {...props}
    >
      {strokes.map(({ d }) => (
        <path
          d={d}
          key={d}
          stroke="currentColor"
          strokeLinejoin="round"
          strokeWidth={strokeWidth}
        />
      ))}
      <circle {...point} className="brand-pulse__point" fill="currentColor" />
    </svg>
  );
};
