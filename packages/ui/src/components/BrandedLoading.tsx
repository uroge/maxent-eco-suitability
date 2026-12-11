import type React from 'react';
import { cn } from '../lib/cn';
import { BrandTrace } from './BrandTrace';

type BrandedLoadingProps = React.ComponentPropsWithoutRef<'div'> & {
  description?: string;
  label: string;
  layout?: 'compact' | 'full-page';
};

export const BrandedLoading: React.FC<BrandedLoadingProps> = ({
  className,
  description,
  label,
  layout = 'compact',
  ...props
}) => {
  return (
    <div
      aria-live="polite"
      className={cn(
        'flex w-full items-center justify-center text-center',
        layout === 'full-page' ? 'min-h-[calc(100vh-var(--header-height))] px-6 py-16' : 'py-12',
        className
      )}
      role="status"
      {...props}
    >
      <div className="flex max-w-sm flex-col items-center">
        <BrandTrace className="size-16 text-primary" />
        <p className="mt-4 text-sm font-semibold text-foreground">{label}</p>
        {description ? (
          <p className="mt-1.5 text-sm leading-6 text-muted-foreground">{description}</p>
        ) : null}
      </div>
    </div>
  );
};
