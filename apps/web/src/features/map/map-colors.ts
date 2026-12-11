type MapColorToken = '--exploration-overlay' | '--exploration-area' | '--exploration-area-halo';

// Tokens can use any CSS color format, so the browser resolves them to sRGB bytes.
export function mapColor(token: MapColorToken): `#${string}` {
  const value = getComputedStyle(document.documentElement).getPropertyValue(token).trim();
  const context = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
  if (!context || !CSS.supports('color', value)) {
    throw new Error(`The map color ${token} is not a valid CSS color.`);
  }
  context.fillStyle = value;
  context.fillRect(0, 0, 1, 1);
  const [red, green, blue] = context.getImageData(0, 0, 1, 1).data;
  return `#${[red!, green!, blue!].map((channel) => channel.toString(16).padStart(2, '0')).join('')}`;
}
