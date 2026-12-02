import type React from 'react';
import { cn } from '../lib/cn';

type SectionHeadingProps = React.ComponentPropsWithoutRef<'h2'> & {
  eyebrow?: string;
};

export const SectionHeading: React.FC<SectionHeadingProps> = ({
  children,
  className,
  eyebrow,
  ...props
}) => {
  return (
    <div>
      {eyebrow ? <p className="mb-3 text-label uppercase text-eyebrow">{eyebrow}</p> : null}
      <h2
        className={cn(
          'font-serif text-heading-2 font-normal text-foreground sm:text-heading-1',
          className
        )}
        {...props}
      >
        {children}
      </h2>
    </div>
  );
};
