import { BrandMark, brandImageColors } from '@ecosuitability/ui';

type BrandIconTileProps = {
  markScale: number;
  radius: number;
  size: number;
  variant: 'full' | 'favicon';
};

export const BrandIconTile: React.FC<BrandIconTileProps> = ({
  markScale,
  radius,
  size,
  variant,
}) => {
  const markSize = size * markScale;

  return (
    <div
      style={{
        alignItems: 'center',
        background: brandImageColors.tile,
        borderRadius: radius,
        color: brandImageColors.foreground,
        display: 'flex',
        height: '100%',
        justifyContent: 'center',
        width: '100%',
      }}
    >
      <BrandMark
        accentColor={brandImageColors.accent}
        height={markSize}
        variant={variant}
        width={markSize}
      />
    </div>
  );
};
