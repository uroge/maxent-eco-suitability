// @vitest-environment node
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

type Rgba = [number, number, number, number];

const stylesheet = readFileSync(new URL('./styles.css', import.meta.url), 'utf8');

function declarations(selector: RegExp): Map<string, string> {
  const match = new RegExp(`(?:^|\\n)${selector.source}\\s*\\{([^}]*)\\}`).exec(stylesheet);
  if (!match) {
    throw new Error(`Missing ${selector.source} block`);
  }

  const body = match[1]!;
  const entries = [...body.matchAll(/(--[\w-]+):\s*([^;]+);/g)].map(
    ([, name, value]) => [name!, value!.trim()] as const
  );

  return new Map(entries);
}

const primitives = declarations(/:root/);
const themes = {
  light: declarations(/:root,\s*\[data-theme='light'\]/),
  dark: declarations(/\[data-theme='dark'\]/),
};

function resolve(theme: Map<string, string>, name: string): string {
  const value = theme.get(name) ?? primitives.get(name);
  if (!value) {
    throw new Error(`Token ${name} is not defined`);
  }

  const reference = /^var\((--[\w-]+)\)$/.exec(value);

  return reference ? resolve(theme, reference[1]!) : value;
}

function parse(color: string): Rgba {
  const hex = /^#([0-9a-f]{6})$/i.exec(color);
  if (hex) {
    const value = Number.parseInt(hex[1]!, 16);

    return [(value >> 16) & 255, (value >> 8) & 255, value & 255, 1];
  }

  const rgb = /^rgb\((\d+) (\d+) (\d+)(?: \/ ([\d.]+))?\)$/.exec(color);
  if (rgb) {
    return [Number(rgb[1]), Number(rgb[2]), Number(rgb[3]), rgb[4] ? Number(rgb[4]) : 1];
  }

  throw new Error(`Unsupported color ${color}`);
}

function composite([r, g, b, a]: Rgba, [br, bg, bb]: Rgba): Rgba {
  return [r * a + br * (1 - a), g * a + bg * (1 - a), b * a + bb * (1 - a), 1];
}

function luminance([r, g, b]: Rgba): number {
  const [lr, lg, lb] = [r, g, b].map((channel) => {
    const value = channel / 255;

    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  });

  return 0.2126 * lr! + 0.7152 * lg! + 0.0722 * lb!;
}

function contrast(theme: Map<string, string>, foreground: string, background: string): number {
  const back = parse(resolve(theme, background));
  const front = composite(parse(resolve(theme, foreground)), back);
  const [light, dark] = [luminance(front), luminance(back)].sort((a, b) => b - a);

  return (light! + 0.05) / (dark! + 0.05);
}

const textPairs = [
  ['--foreground', '--background'],
  ['--foreground', '--surface'],
  ['--foreground', '--surface-subtle'],
  ['--foreground', '--muted'],
  ['--muted-foreground', '--background'],
  ['--muted-foreground', '--surface'],
  ['--muted-foreground', '--surface-subtle'],
  ['--muted-foreground', '--muted'],
  ['--primary', '--background'],
  ['--primary', '--surface'],
  ['--primary-foreground', '--primary'],
  ['--primary-foreground', '--primary-hover'],
  ['--secondary-foreground', '--secondary'],
  ['--accent-foreground', '--accent'],
  ['--selected-foreground', '--selected'],
  ['--inverse-foreground', '--hero'],
  ['--lichen', '--hero'],
  ['--eyebrow', '--background'],
  ['--eyebrow', '--surface'],
  ['--hero-foreground', '--hero'],
  ['--inverse-muted', '--hero'],
  ['--lichen-foreground', '--lichen'],
  ['--lichen-foreground', '--lichen-hover'],
  ['--information-foreground', '--information'],
  ['--success-foreground', '--success'],
  ['--warning-foreground', '--warning'],
  ['--destructive-foreground', '--destructive'],
  ['--information', '--information-surface'],
  ['--success', '--success-surface'],
  ['--warning', '--warning-surface'],
  ['--destructive', '--destructive-surface'],
] as const;

describe.each(Object.entries(themes))('%s theme tokens', (_, theme) => {
  it.each(textPairs)('%s on %s meets WCAG AA for body text', (foreground, background) => {
    expect(contrast(theme, foreground, background)).toBeGreaterThanOrEqual(4.5);
  });

  it('keeps the focus ring visible against the page and surfaces', () => {
    expect(contrast(theme, '--focus', '--background')).toBeGreaterThanOrEqual(3);
    expect(contrast(theme, '--focus', '--surface')).toBeGreaterThanOrEqual(3);
  });

  it('keeps ember map highlights visible against surfaces', () => {
    expect(contrast(theme, '--ember', '--surface')).toBeGreaterThanOrEqual(3);
  });

  it('defines the lichen accent, eyebrow and ember map roles', () => {
    for (const name of [
      '--lichen',
      '--lichen-hover',
      '--lichen-foreground',
      '--eyebrow',
      '--selected',
      '--ember',
    ]) {
      expect(() => parse(resolve(theme, name))).not.toThrow();
    }
  });

  it('gives success a different colour from the brand primary', () => {
    expect(resolve(theme, '--success')).not.toBe(resolve(theme, '--primary'));
    expect(contrast(theme, '--success', '--primary')).toBeGreaterThan(1.15);
  });
});

describe('retired tokens', () => {
  it.each(['--space-\\d+', '--control-height', '--inverse-surface[\\w-]*', '--ring'])(
    'no longer defines %s',
    (name) => {
      expect(stylesheet).not.toMatch(new RegExp(`${name}\\s*:`));
    }
  );
});

describe('radius scale', () => {
  it('provides control, card, panel and pill radii', () => {
    expect(primitives.get('--radius-control')).toBe('0.625rem');
    expect(primitives.get('--radius-card')).toBe('1rem');
    expect(primitives.get('--radius-panel')).toBe('1.5rem');
    expect(primitives.get('--radius-pill')).toBe('9999px');
  });
});

describe('type scale', () => {
  const theme = declarations(/@theme inline/);

  it.each([
    ['display', '4.5rem', '4.75rem'],
    ['heading-1', '2.75rem', '3.125rem'],
    ['heading-2', '1.75rem', '2.125rem'],
    ['heading-3', '1.125rem', '1.625rem'],
    ['body', '1rem', '1.625rem'],
    ['small', '0.875rem', '1.375rem'],
    ['label', '0.75rem', '1rem'],
    ['data', '0.8125rem', '1.25rem'],
  ])('defines the %s step as %s on %s', (step, size, lineHeight) => {
    expect(primitives.get(`--type-${step}`)).toBe(size);
    expect(primitives.get(`--type-${step}-leading`)).toBe(lineHeight);
    expect(theme.get(`--text-${step}`)).toBe(`var(--type-${step})`);
    expect(theme.get(`--text-${step}--line-height`)).toBe(`var(--type-${step}-leading)`);
  });

  it('pairs Fraunces display, Geist interface and Geist Mono data families', () => {
    expect(theme.get('--font-serif')).toBe('var(--font-fraunces)');
    expect(theme.get('--font-sans')).toBe('var(--font-geist)');
    expect(theme.get('--font-mono')).toBe('var(--font-geist-mono)');
  });
});

describe('map and chart tokens', () => {
  it('paints suitability with the six-stop Terrain ramp', () => {
    expect(
      [
        '--suitability-0',
        '--suitability-1',
        '--suitability-2',
        '--suitability-3',
        '--suitability-4',
        '--suitability-5',
      ].map((name) => primitives.get(name))
    ).toEqual(['#efe9d6', '#d6cf8c', '#97b86a', '#4e9361', '#1d6650', '#0f3d3b']);
  });

  it.each(Object.entries(themes))(
    'keeps occurrence points visible on every ramp stop in the %s theme',
    (_, theme) => {
      const point = resolve(theme, '--map-occurrence');
      const ring = resolve(theme, '--map-occurrence-ring');
      expect(point).not.toBe(ring);
      for (const stop of ['--suitability-0', '--suitability-5']) {
        const pointContrast = contrast(theme, '--map-occurrence', stop);
        const ringContrast = contrast(theme, '--map-occurrence-ring', stop);
        expect(Math.max(pointContrast, ringContrast)).toBeGreaterThanOrEqual(3);
      }
    }
  );

  it('exposes chart colours as Tailwind colour utilities', () => {
    const theme = declarations(/@theme inline/);

    expect(theme.get('--color-chart-primary')).toBe('var(--chart-primary)');
    expect(theme.get('--color-chart-grid')).toBe('var(--chart-grid)');
  });

  it.each(Object.entries(themes))('defines chart colours in the %s theme', (_, theme) => {
    for (const name of ['--chart-primary', '--chart-secondary', '--chart-grid', '--chart-axis']) {
      expect(() => parse(resolve(theme, name))).not.toThrow();
    }
  });
});

describe('series tokens', () => {
  const names = [
    '--series-temperature',
    '--series-precipitation',
    '--series-elevation',
    '--series-forest-cover',
  ];

  it.each(Object.entries(themes))(
    'read on the %s surface and step apart in lightness',
    (_, theme) => {
      for (const name of names) {
        expect(contrast(theme, name, '--surface')).toBeGreaterThanOrEqual(3);
      }

      const values = names
        .map((name) => {
          const [r, g, b] = parse(resolve(theme, name)).map((channel) => {
            const value = channel / 255;

            return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
          });

          return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
        })
        .sort((left, right) => left - right);

      for (let index = 1; index < values.length; index += 1) {
        expect(values[index]! - values[index - 1]!).toBeGreaterThan(0.035);
      }
    }
  );
});
