import type React from 'react';
import { brandGeometry, brandViewBox } from './brand-geometry';
import { cn } from '../lib/cn';

interface AnimatedBrandMarkProps extends React.ComponentPropsWithoutRef<'svg'> {
  accentColor?: string;
  title?: string;
}

export const AnimatedBrandMark: React.FC<AnimatedBrandMarkProps> = ({
  accentColor = 'var(--lichen)',
  className,
  title,
  ...props
}) => {
  const { point, strokeWidth, strokes } = brandGeometry.full;

  return (
    <svg
      aria-hidden={title ? undefined : true}
      aria-label={title}
      className={cn('brand-mark-animated', className)}
      fill="none"
      role={title ? 'img' : undefined}
      viewBox={brandViewBox}
      {...props}
    >
      {title ? <title>{title}</title> : null}
      <g
        fill="none"
        stroke="currentColor"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth={strokeWidth}
      >
        {strokes.map(({ d, opacity }, index) => (
          <path
            className={`brand-mark-animated__contour brand-mark-animated__contour--${index + 1}`}
            d={d}
            key={d}
            pathLength="1"
            strokeOpacity={opacity}
          />
        ))}
      </g>
      {[1, 2].map((ring) => (
        <circle
          {...point}
          className={`brand-mark-animated__ring brand-mark-animated__ring--${ring}`}
          fill="none"
          key={ring}
          stroke={accentColor}
          strokeWidth={0.6}
        />
      ))}
      <circle {...point} className="brand-mark-animated__point" fill={accentColor} />
    </svg>
  );
};
