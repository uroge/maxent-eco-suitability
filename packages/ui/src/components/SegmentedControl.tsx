'use client';

import * as Primitive from '@radix-ui/react-radio-group';
import type React from 'react';
import { cn } from '../lib/cn';

type SegmentedOption<Value extends string> = {
  label: string;
  value: Value;
};

type SegmentedControlProps<Value extends string> = {
  className?: string;
  label: string;
  onValueChange: (value: Value) => void;
  options: readonly SegmentedOption<Value>[];
  value: Value;
};

// A single-choice pill track with roving focus and arrow-key selection.
export const SegmentedControl = <Value extends string>({
  className,
  label,
  onValueChange,
  options,
  value,
}: SegmentedControlProps<Value>): React.ReactElement => (
  <Primitive.Root
    aria-label={label}
    className={cn('grid auto-cols-fr grid-flow-col gap-1 rounded-lg bg-muted p-1', className)}
    onValueChange={(next) => onValueChange(next as Value)}
    value={value}
  >
    {options.map((option) => (
      <Primitive.Item
        className="min-h-11 rounded-md px-3 text-sm font-medium text-muted-foreground outline-none transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-focus data-[state=checked]:bg-surface data-[state=checked]:font-semibold data-[state=checked]:text-foreground data-[state=checked]:shadow-card"
        key={option.value}
        value={option.value}
      >
        {option.label}
      </Primitive.Item>
    ))}
  </Primitive.Root>
);
