import type React from 'react';
import { cn } from '../lib/cn';
import { controlChrome } from '../lib/control';

export type InputProps = React.ComponentProps<'input'> & { invalid?: boolean };

export const Input: React.FC<InputProps> = ({ className, invalid, ref, ...props }) => (
  <input
    ref={ref}
    aria-invalid={invalid || undefined}
    className={cn(controlChrome, 'placeholder:text-muted-foreground', className)}
    {...props}
  />
);
