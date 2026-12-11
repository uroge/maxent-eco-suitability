import { cva, type VariantProps } from 'class-variance-authority';
import { CircleCheck, Info, OctagonAlert, TriangleAlert } from 'lucide-react';
import type React from 'react';
import { cn } from '../lib/cn';

const variants = cva('flex gap-3 rounded-xl border p-4 text-sm text-foreground', {
  variants: {
    variant: {
      information: 'border-information-border bg-information-surface',
      success: 'border-success-border bg-success-surface',
      warning: 'border-warning-border bg-warning-surface',
      destructive: 'border-destructive-border bg-destructive-surface',
    },
  },
  defaultVariants: { variant: 'information' },
});

const icons = {
  information: { Icon: Info, className: 'text-information' },
  success: { Icon: CircleCheck, className: 'text-success' },
  warning: { Icon: TriangleAlert, className: 'text-warning' },
  destructive: { Icon: OctagonAlert, className: 'text-destructive' },
} as const;

type AlertProps = Omit<React.ComponentProps<'div'>, 'title'> &
  VariantProps<typeof variants> & {
    title?: React.ReactNode;
  };

export const Alert: React.FC<AlertProps> = ({ children, className, title, variant, ...props }) => {
  const { Icon, className: iconClassName } = icons[variant ?? 'information'];

  return (
    <div
      className={cn(variants({ variant }), className)}
      role={variant === 'destructive' ? 'alert' : 'status'}
      {...props}
    >
      <Icon aria-hidden="true" className={cn('mt-0.5 size-4 shrink-0', iconClassName)} />
      <div className="min-w-0 flex-1">
        {title ? <p className="font-semibold">{title}</p> : null}
        <div className={title ? 'mt-1 text-muted-foreground' : undefined}>{children}</div>
      </div>
    </div>
  );
};
