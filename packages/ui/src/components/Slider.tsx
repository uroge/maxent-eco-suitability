'use client';

import * as Primitive from '@radix-ui/react-slider';
import type React from 'react';
import { cn } from '../lib/cn';

type SliderProps = React.ComponentProps<typeof Primitive.Root> & { thumbLabel?: string };

export const Slider: React.FC<SliderProps> = ({ className, ref, thumbLabel, ...props }) => (
  <Primitive.Root
    ref={ref}
    className={cn('relative flex h-11 w-full touch-none select-none items-center', className)}
    {...props}
  >
    <Primitive.Track className="relative h-1.5 grow rounded-full bg-muted">
      <Primitive.Range className="absolute h-full rounded-full bg-primary" />
    </Primitive.Track>
    <Primitive.Thumb
      aria-label={thumbLabel}
      className="relative block size-5 rounded-full border-2 border-primary bg-surface shadow-card outline-none transition-transform hover:scale-110 focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-offset-2 focus-visible:ring-offset-background after:absolute after:-inset-3 after:content-['']"
    />
  </Primitive.Root>
);
