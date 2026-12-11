import type React from 'react';
import { cn } from '../lib/cn';
import type { BrandMarkVariant } from './brand-geometry';
import { BrandMark } from './BrandMark';

type BrandLockupLayout = 'horizontal' | 'stacked' | 'app-bar';

type BrandLockupTone = 'default' | 'inverse';

interface BrandLockupProps extends React.ComponentPropsWithoutRef<'div'> {
  descriptor?: string;
  layout?: BrandLockupLayout;
  tone?: BrandLockupTone;
}

type LayoutStyle = {
  container: string;
  mark: string;
  markVariant: BrandMarkVariant;
  wordmark: string;
  descriptor: string | null;
};

const layouts: Record<BrandLockupLayout, LayoutStyle> = {
  horizontal: {
    container: 'items-center gap-3',
    mark: 'size-9',
    markVariant: 'compact',
    wordmark: 'text-xl',
    descriptor: 'text-xs',
  },
  stacked: {
    container: 'flex-col items-center gap-2.5 text-center',
    mark: 'size-14',
    markVariant: 'full',
    wordmark: 'text-2xl',
    descriptor: 'text-label uppercase',
  },
  'app-bar': {
    container: 'items-center gap-2.5',
    mark: 'size-7',
    markVariant: 'compact',
    wordmark: 'text-lg',
    descriptor: null,
  },
};

const tones: Record<BrandLockupTone, { mark: string; wordmark: string; descriptor: string }> = {
  default: {
    mark: 'text-primary',
    wordmark: 'text-foreground',
    descriptor: 'text-muted-foreground',
  },
  inverse: {
    mark: 'text-inverse-foreground',
    wordmark: 'text-inverse-foreground',
    descriptor: 'text-inverse-muted',
  },
};

export const BrandLockup: React.FC<BrandLockupProps> = ({
  className,
  descriptor,
  layout = 'horizontal',
  tone = 'default',
  ...props
}) => {
  const style = layouts[layout];
  const colors = tones[tone];

  return (
    <div className={cn('flex min-w-0', style.container, className)} {...props}>
      <BrandMark
        className={cn('shrink-0', style.mark, colors.mark)}
        pointRing={tone === 'default'}
        variant={style.markVariant}
      />
      <span className="min-w-0">
        <span
          className={cn(
            'block truncate font-serif font-medium leading-none tracking-tight',
            style.wordmark,
            colors.wordmark
          )}
        >
          EcoSuitability
        </span>
        {descriptor && style.descriptor ? (
          <span
            className={cn(
              'mt-1.5 block truncate leading-none',
              style.descriptor,
              colors.descriptor
            )}
          >
            {descriptor}
          </span>
        ) : null}
      </span>
    </div>
  );
};
