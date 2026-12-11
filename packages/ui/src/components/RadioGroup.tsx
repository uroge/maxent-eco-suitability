'use client';

import * as Primitive from '@radix-ui/react-radio-group';
import type React from 'react';
import { cn } from '../lib/cn';

export const RadioGroup = Primitive.Root;

export const RadioGroupItem: React.FC<React.ComponentProps<typeof Primitive.Item>> = ({
  className,
  ref,
  ...props
}) => (
  <Primitive.Item
    ref={ref}
    className={cn(
      'relative flex size-5 shrink-0 items-center justify-center rounded-full border border-border-strong bg-surface outline-none transition-colors focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-offset-2 focus-visible:ring-offset-background data-[state=checked]:border-primary disabled:bg-disabled after:absolute after:-inset-3 after:content-[""]',
      className
    )}
    {...props}
  >
    <Primitive.Indicator className="size-2.5 rounded-full bg-primary" />
  </Primitive.Item>
);
