import { ImageResponse } from 'next/og';
import { BrandIconTile } from '@/components/BrandIconTile';

export const size = {
  height: 180,
  width: 180,
};

export const contentType = 'image/png';

export default function AppleIcon() {
  return new ImageResponse(
    <BrandIconTile markScale={0.62} radius={0} size={size.width} variant="full" />,
    size
  );
}
