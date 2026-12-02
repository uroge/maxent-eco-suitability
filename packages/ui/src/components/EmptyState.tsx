import type React from 'react';
import { cn } from '../lib/cn';

type EmptyStateProps = React.ComponentProps<'section'> & {
  title: string;
  description: string;
  illustration?: React.ReactNode;
};

export const EmptyState: React.FC<EmptyStateProps> = ({
  children,
  className,
  description,
  illustration,
  title,
  ...props
}) => (
  <section
    className={cn(
      'rounded-2xl border border-dashed border-border-strong bg-surface-subtle px-6 py-10 text-center sm:px-10',
      className
    )}
    {...props}
  >
    {illustration ? (
      <div className="mx-auto mb-5 flex justify-center text-muted-foreground">{illustration}</div>
    ) : null}
    <h2 className="text-heading-3">{title}</h2>
    <p className="mx-auto mt-2 max-w-lg text-sm text-muted-foreground">{description}</p>
    {children ? <div className="mt-6 flex justify-center gap-3">{children}</div> : null}
  </section>
);
