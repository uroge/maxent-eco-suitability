import { useId } from 'react';
import type { StudyAreaPreviewModel } from './study-area-model';

type StudyAreaPreviewProps = { model: StudyAreaPreviewModel };

const viewport = { width: 480, height: 240, margin: 12 } as const;

export const StudyAreaPreview: React.FC<StudyAreaPreviewProps> = ({ model }) => {
  const titleId = useId();
  const { area, extent, points } = model;
  // Zoom to the area with some context, or show every predictor cell when nothing is cropped.
  const context = area
    ? Math.max(area.bounds[2] - area.bounds[0], area.bounds[3] - area.bounds[1]) * 0.35
    : 0;
  const domain = area
    ? ([
        area.bounds[0] - context,
        area.bounds[1] - context,
        area.bounds[2] + context,
        area.bounds[3] + context,
      ] as const)
    : extent;
  const scale = Math.min(
    (viewport.width - 2 * viewport.margin) / (domain[2] - domain[0]),
    (viewport.height - 2 * viewport.margin) / (domain[3] - domain[1])
  );
  const left = (viewport.width - (domain[2] - domain[0]) * scale) / 2;
  const top = (viewport.height - (domain[3] - domain[1]) * scale) / 2;
  const place = ([longitude, latitude]: readonly [number, number]): [number, number] => [
    left + (longitude - domain[0]) * scale,
    top + (domain[3] - latitude) * scale,
  ];
  const [west, north] = place([extent[0], extent[3]]);
  const [east, south] = place([extent[2], extent[1]]);
  // An area can continue past 180 degrees, so points are drawn next to it.
  const middle = area ? (area.bounds[0] + area.bounds[2]) / 2 : (extent[0] + extent[2]) / 2;

  return (
    <svg
      aria-labelledby={titleId}
      className="h-auto w-full overflow-hidden rounded-lg border border-border bg-surface-subtle"
      role="img"
      viewBox={`0 0 ${viewport.width} ${viewport.height}`}
    >
      <title id={titleId}>Estimated study area</title>
      <rect
        data-predictor-area="true"
        fill="var(--muted)"
        height={south - north}
        stroke="var(--border-strong)"
        width={east - west}
        x={west}
        y={north}
      />
      {area ? (
        <polygon
          data-study-area="true"
          fill="var(--primary)"
          fillOpacity="0.18"
          points={area.outline.map((point) => place(point).join(',')).join(' ')}
          stroke="var(--primary)"
          strokeWidth="1.5"
        />
      ) : null}
      {points.map(([longitude, latitude], index) => {
        const [x, y] = place([longitude + 360 * Math.round((middle - longitude) / 360), latitude]);
        return (
          <circle
            cx={x}
            cy={y}
            fill="var(--map-occurrence)"
            key={index}
            r="2.5"
            stroke="var(--foreground)"
            strokeOpacity="0.5"
          />
        );
      })}
    </svg>
  );
};
