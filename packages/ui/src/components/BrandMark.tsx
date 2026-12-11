import type React from 'react';
import { brandGeometry, brandViewBox, type BrandMarkVariant } from './brand-geometry';

interface BrandMarkProps extends React.ComponentPropsWithoutRef<'svg'> {
  accentColor?: string;
  pointRing?: boolean;
  title?: string;
  variant?: BrandMarkVariant;
}

export const BrandMark: React.FC<BrandMarkProps> = ({
  accentColor = 'var(--lichen)',
  pointRing = false,
  title,
  variant = 'full',
  ...props
}) => {
  const { point, strokeWidth, strokes } = brandGeometry[variant];

  return (
    <svg
      aria-hidden={title ? undefined : true}
      aria-label={title}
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
        {strokes.map(({ d, opacity }) => (
          <path d={d} key={d} strokeOpacity={opacity} />
        ))}
      </g>
      <circle
        {...point}
        fill={accentColor}
        stroke={pointRing ? 'currentColor' : undefined}
        strokeWidth={pointRing ? strokeWidth / 3 : undefined}
      />
    </svg>
  );
};
