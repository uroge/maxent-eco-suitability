import type React from 'react';
import { cn } from '../lib/cn';
import { brandGeometry, brandViewBox } from './brand-geometry';

type BrandTraceProps = React.ComponentPropsWithoutRef<'svg'>;

export const BrandTrace: React.FC<BrandTraceProps> = ({ className, ...props }) => {
  const { point, strokeWidth, strokes } = brandGeometry.full;
  const outlines = strokes.filter(({ part }) => part !== 'stem');

  return (
    <svg
      aria-hidden="true"
      className={cn('brand-trace', className)}
      fill="none"
      viewBox={brandViewBox}
      {...props}
    >
      <g fill="none" strokeLinecap="round" strokeLinejoin="round" strokeWidth={strokeWidth}>
        <g className="text-border">
          {outlines.map(({ d }) => (
            <path d={d} key={`track-${d}`} stroke="currentColor" />
          ))}
        </g>
        {outlines.map(({ d, opacity }, index) => (
          <path
            className={`brand-trace__path brand-trace__path--${index + 1}`}
            d={d}
            key={d}
            pathLength="1"
            stroke="currentColor"
            strokeOpacity={opacity}
          />
        ))}
      </g>
      <circle {...point} className="brand-trace__point" fill="var(--lichen)" />
    </svg>
  );
};
