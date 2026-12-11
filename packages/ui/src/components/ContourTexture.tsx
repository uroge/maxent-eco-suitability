import type React from 'react';
import { cn } from '../lib/cn';

const contours = [
  'M-40 420C120 360 200 260 360 250S620 330 760 280S900 150 960 140',
  'M-40 450C130 395 220 300 370 292S610 365 770 318S910 190 960 182',
  'M-40 480C140 430 240 340 380 334S600 400 780 356S920 230 960 224',
  'M-40 510C150 465 260 380 390 376S590 435 790 394S930 270 960 266',
  'M-40 390C110 325 180 220 350 208S630 295 750 242S890 110 960 98',
  'M-40 360C100 290 160 180 340 166S640 260 740 204S880 70 960 56',
  'M-40 330C90 255 140 140 330 124S650 225 730 166S870 30 960 14',
  'M520 470C560 430 640 425 680 455S700 530 650 545S500 520 520 470Z',
  'M545 475C570 450 625 448 650 468S660 515 630 524S530 505 545 475Z',
] as const;

type ContourTextureProps = React.ComponentPropsWithoutRef<'svg'> & {
  drift?: boolean;
};

export const ContourTexture: React.FC<ContourTextureProps> = ({
  className,
  drift = false,
  ...props
}) => (
  <svg
    aria-hidden="true"
    className={cn(
      'pointer-events-none absolute inset-0 h-full w-full opacity-[0.09]',
      drift && 'contour-drift',
      className
    )}
    fill="none"
    preserveAspectRatio="xMidYMid slice"
    viewBox="0 0 900 560"
    {...props}
  >
    <g stroke="currentColor" strokeWidth="1">
      {contours.map((d) => (
        <path d={d} key={d} />
      ))}
    </g>
  </svg>
);
