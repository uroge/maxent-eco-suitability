import { z } from 'zod';

// Colour ramps for habitat suitability, low (0) to high (1). The tile service
// renders the same stops; keep services/tiles/app/colors.py in step with these.
export const suitabilityRamps = {
  terrain: ['#efe9d6', '#d6cf8c', '#97b86a', '#4e9361', '#1d6650', '#0f3d3b'],
  viridis: ['#440154', '#414487', '#2a788e', '#22a884', '#7ad151', '#fde725'],
} as const satisfies Record<string, readonly string[]>;

export const suitabilityRampSchema = z.enum(['terrain', 'viridis']);

export type SuitabilityRamp = z.infer<typeof suitabilityRampSchema>;

/** The ramp maps open with until the user picks another. */
export const defaultSuitabilityRamp: SuitabilityRamp = 'terrain';

const channels = (hex: string): [number, number, number] => {
  const value = Number.parseInt(hex.slice(1), 16);

  return [(value >> 16) & 255, (value >> 8) & 255, value & 255];
};

const toHex = (channel: number): string => Math.round(channel).toString(16).padStart(2, '0');

/** The ramp colour for a suitability value, interpolated linearly in sRGB. */
export const suitabilityRampColor = (ramp: SuitabilityRamp, value: number): string => {
  const stops = suitabilityRamps[ramp];
  const position = Math.min(1, Math.max(0, value)) * (stops.length - 1);
  const lower = Math.floor(position);
  const upper = Math.min(stops.length - 1, lower + 1);
  const fraction = position - lower;
  const from = channels(stops[lower]!);
  const to = channels(stops[upper]!);

  return `#${from.map((channel, index) => toHex(channel + (to[index]! - channel) * fraction)).join('')}`;
};
