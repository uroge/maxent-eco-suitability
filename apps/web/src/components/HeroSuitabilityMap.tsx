const bands = [
  {
    token: '--suitability-1',
    paths: [
      'M-20 420C80 300 160 180 300 160C440 140 520 60 680 90C800 110 840 220 820 320C800 430 700 470 600 520C480 580 300 640 140 600C40 575 -60 520 -20 420Z',
    ],
  },
  {
    token: '--suitability-2',
    paths: [
      'M60 410C140 320 210 240 320 225C430 210 500 150 620 170C720 188 750 270 730 340C710 410 640 440 560 470C460 510 320 545 200 520C110 500 30 470 60 410Z',
    ],
  },
  {
    token: '--suitability-3',
    paths: [
      'M150 420C190 350 250 300 330 295C410 290 440 340 420 390C400 440 330 470 260 470C190 470 125 465 150 420Z',
      'M520 260C560 220 640 215 680 255C715 290 700 350 650 375C600 400 530 390 505 345C485 310 490 285 520 260Z',
    ],
  },
  {
    token: '--suitability-4',
    paths: [
      'M200 418C228 368 278 340 326 340C374 340 392 378 376 410C360 442 312 456 270 454C228 452 186 444 200 418Z',
      'M556 282C582 256 632 256 654 282C676 308 664 344 632 357C600 370 556 360 543 333C533 311 538 297 556 282Z',
    ],
  },
  {
    token: '--suitability-5',
    paths: [
      'M258 404C273 384 299 373 322 376C345 379 350 399 340 415C330 431 301 437 280 432C261 428 248 419 258 404Z',
      'M590 300C602 290 622 290 632 302C642 314 636 330 620 335C604 340 586 332 584 320C582 312 584 306 590 300Z',
    ],
  },
] as const;

const topoLines = [
  'M-20 80C120 60 220 120 360 96S600 30 820 70',
  'M-20 120C130 100 230 160 370 136S610 70 820 110',
  'M-20 160C140 140 240 200 380 176S620 110 820 150',
  'M-20 480C130 460 250 520 410 500S630 440 820 470',
  'M-20 520C140 500 260 560 420 540S640 480 820 510',
  'M-20 560C150 540 270 600 430 580S650 520 820 550',
] as const;

const occurrences = [
  [300, 392],
  [318, 410],
  [276, 420],
  [342, 372],
  [250, 440],
  [230, 395],
  [612, 312],
  [628, 296],
  [596, 330],
  [660, 320],
  [572, 290],
  [410, 260],
  [180, 470],
  [470, 420],
  [700, 250],
  [380, 440],
] as const;

const river = 'M-10 250C120 262 200 300 262 282S420 202 522 212S700 300 820 282';

type HeroSuitabilityMapProps = {
  className?: string;
};

// An illustrative suitability map drawn with the live map tokens, so it follows the theme.
export const HeroSuitabilityMap: React.FC<HeroSuitabilityMapProps> = ({ className }) => (
  <div
    aria-label="Scientific atlas illustration showing habitat suitability, predictor coverage, and species occurrences"
    className={className}
    role="img"
  >
    <svg
      aria-hidden="true"
      className="block size-full"
      data-atlas-composition="map"
      preserveAspectRatio="xMidYMid slice"
      viewBox="0 0 800 600"
    >
      <rect fill="var(--map-hero-ground)" height="600" width="800" />
      <g fill="none" stroke="var(--map-hero-topo)" strokeWidth="1">
        {topoLines.map((d) => (
          <path d={d} key={d} />
        ))}
      </g>
      <path
        d="M690 470C730 450 790 460 810 490L810 610L640 610C630 560 650 490 690 470Z"
        fill="var(--map-hero-water)"
      />
      <path
        d={river}
        fill="none"
        stroke="var(--map-hero-water)"
        strokeLinecap="round"
        strokeWidth="7"
      />
      <path
        d={river}
        fill="none"
        stroke="var(--map-hero-water-line)"
        strokeLinecap="round"
        strokeWidth="1.2"
      />
      <path
        d="M140 -10C170 120 120 260 210 360S260 520 230 620"
        fill="none"
        stroke="var(--map-hero-road)"
        strokeWidth="2.5"
      />
      <g>
        {bands.flatMap(({ paths, token }) =>
          paths.map((d) => <path d={d} fill={`var(${token})`} key={d} />)
        )}
      </g>
      <g fill="none" stroke="var(--map-hero-contour)" strokeWidth="0.8">
        {bands.slice(1).flatMap(({ paths }) => paths.map((d) => <path d={d} key={d} />))}
      </g>
      <g
        data-atlas-element="occurrence-focus"
        fill="var(--map-occurrence)"
        stroke="var(--map-occurrence-ring)"
        strokeWidth="1.6"
      >
        {occurrences.map(([x, y]) => (
          <circle cx={x} cy={y} key={`${x}-${y}`} r="4.2" />
        ))}
      </g>
    </svg>
  </div>
);
