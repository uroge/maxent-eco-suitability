import { ImageResponse } from 'next/og';
import { BrandIconTile } from '@/components/BrandIconTile';

const icons = {
  favicon: { markScale: 0.78, radius: 7, size: 32, variant: 'favicon' },
  app: { markScale: 0.62, radius: 0, size: 512, variant: 'full' },
} as const;

type IconProps = {
  id: Promise<string | number>;
};

export function generateImageMetadata() {
  return Object.entries(icons).map(([id, { size }]) => ({
    contentType: 'image/png',
    id,
    size: { height: size, width: size },
  }));
}

export default async function Icon({ id }: IconProps) {
  const icon = (await id) === 'app' ? icons.app : icons.favicon;

  return new ImageResponse(<BrandIconTile {...icon} />, {
    height: icon.size,
    width: icon.size,
  });
}
