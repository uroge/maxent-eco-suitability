import { cva, type VariantProps } from 'class-variance-authority';
import type React from 'react';
import { cn } from '../lib/cn';

const cardVariants = cva('border border-border bg-surface', {
  variants: {
    variant: {
      default: 'rounded-xl shadow-card',
      floating: 'rounded-2xl bg-surface/90 shadow-overlay backdrop-blur-md',
    },
  },
  defaultVariants: { variant: 'default' },
});

type CardProps = React.ComponentPropsWithoutRef<'section'> & VariantProps<typeof cardVariants>;

export const Card: React.FC<CardProps> = ({ className, variant, ...props }) => {
  return <section className={cn(cardVariants({ variant }), className)} {...props} />;
};
