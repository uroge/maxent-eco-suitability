export const brandViewBox = '0 0 64 64';

const focalPoint = { x: 36, y: 28 } as const;

// Outer leaf: two mirrored cubic arcs on the 45° axis, as [start, c1, c2, tip, c3, c4].
const leafControlPoints = [
  [12, 52],
  [12, 28],
  [28, 12],
  [52, 12],
  [52, 36],
  [36, 52],
] as const;

function leafPath(scale: number): string {
  const [start, c1, c2, tip, c3, c4] = leafControlPoints.map(([x, y]) => {
    const scaledX = focalPoint.x + (x - focalPoint.x) * scale;
    const scaledY = focalPoint.y + (y - focalPoint.y) * scale;

    return `${Number(scaledX.toFixed(1))} ${Number(scaledY.toFixed(1))}`;
  });

  return `M${start}C${c1} ${c2} ${tip}C${c3} ${c4} ${start}Z`;
}

const stemPath = 'M6 58L12 52';

export type BrandMarkVariant = 'full' | 'compact' | 'favicon';

type BrandStroke = {
  d: string;
  opacity: number;
  part: 'stem' | 'leaf' | 'contour';
};

type BrandGeometry = {
  strokes: readonly BrandStroke[];
  strokeWidth: number;
  point: { cx: number; cy: number; r: number };
};

const point = (r: number) => ({ cx: focalPoint.x, cy: focalPoint.y, r });

export const brandGeometry: Record<BrandMarkVariant, BrandGeometry> = {
  full: {
    strokes: [
      { d: stemPath, opacity: 1, part: 'stem' },
      { d: leafPath(1), opacity: 1, part: 'leaf' },
      { d: leafPath(0.66), opacity: 0.75, part: 'contour' },
      { d: leafPath(0.33), opacity: 0.55, part: 'contour' },
    ],
    strokeWidth: 3,
    point: point(3.2),
  },
  compact: {
    strokes: [
      { d: stemPath, opacity: 1, part: 'stem' },
      { d: leafPath(1), opacity: 1, part: 'leaf' },
      { d: leafPath(0.5), opacity: 0.7, part: 'contour' },
    ],
    strokeWidth: 4.4,
    point: point(4),
  },
  favicon: {
    strokes: [{ d: leafPath(1), opacity: 1, part: 'leaf' }],
    strokeWidth: 7,
    point: point(7.5),
  },
};
