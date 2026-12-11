'use client';

import * as Primitive from '@radix-ui/react-tabs';
import { cva } from 'class-variance-authority';
import { createContext, useContext } from 'react';
import type React from 'react';
import { cn } from '../lib/cn';

type TabsVariant = 'underline' | 'segmented';

const TabsVariantContext = createContext<TabsVariant>('underline');

const listVariants = cva('', {
  variants: {
    variant: {
      underline: 'flex min-h-11 gap-1 border-b border-border',
      segmented: 'inline-flex gap-1 rounded-xl bg-muted p-1',
    },
  },
});

const triggerVariants = cva(
  'text-sm text-muted-foreground outline-none transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-focus',
  {
    variants: {
      variant: {
        underline:
          'min-h-11 border-b-2 border-transparent px-3 data-[state=active]:border-primary data-[state=active]:text-foreground',
        segmented:
          'min-h-11 rounded-lg px-3.5 font-medium data-[state=active]:bg-surface data-[state=active]:font-semibold data-[state=active]:text-foreground data-[state=active]:shadow-card',
      },
    },
  }
);

export const Tabs = Primitive.Root;

type TabsListProps = React.ComponentProps<typeof Primitive.List> & { variant?: TabsVariant };

export const TabsList: React.FC<TabsListProps> = ({
  className,
  ref,
  variant = 'underline',
  ...props
}) => (
  <TabsVariantContext.Provider value={variant}>
    <Primitive.List ref={ref} className={cn(listVariants({ variant }), className)} {...props} />
  </TabsVariantContext.Provider>
);

export const TabsTrigger: React.FC<React.ComponentProps<typeof Primitive.Trigger>> = ({
  className,
  ref,
  ...props
}) => {
  const variant = useContext(TabsVariantContext);

  return (
    <Primitive.Trigger
      ref={ref}
      className={cn(triggerVariants({ variant }), className)}
      {...props}
    />
  );
};

export const TabsContent = Primitive.Content;
