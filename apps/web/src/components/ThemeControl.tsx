'use client';

import { Monitor, Moon, Sun } from 'lucide-react';
import { useSyncExternalStore } from 'react';
import { cn } from '@ecosuitability/ui';
import { applyAppearance, type Appearance } from '@/appearance';

const options = [
  { icon: Sun, label: 'Light', value: 'light' },
  { icon: Moon, label: 'Dark', value: 'dark' },
  { icon: Monitor, label: 'System', value: 'system' },
] as const satisfies readonly { icon: typeof Sun; label: string; value: Appearance }[];

// The root element's data-appearance attribute is the source of truth; the
// bootstrap script sets it before paint and applyAppearance updates it.
const subscribe = (onChange: () => void): (() => void) => {
  const observer = new MutationObserver(onChange);
  observer.observe(document.documentElement, { attributeFilter: ['data-appearance'] });

  return () => observer.disconnect();
};

const readAppearance = (): Appearance => {
  const value = document.documentElement.dataset.appearance;

  return value === 'light' || value === 'dark' ? value : 'system';
};

const serverAppearanceSnapshot = (): Appearance => 'system';

type ThemeControlProps = {
  className?: string;
};

export const ThemeControl: React.FC<ThemeControlProps> = ({ className }) => {
  const appearance = useSyncExternalStore(subscribe, readAppearance, serverAppearanceSnapshot);

  return (
    <div
      aria-label="Colour theme"
      className={cn('inline-flex items-center gap-0.5 rounded-lg bg-muted p-0.5', className)}
      role="radiogroup"
    >
      {options.map(({ icon: Icon, label, value }) => {
        const selected = appearance === value;

        return (
          <button
            aria-checked={selected}
            aria-label={label}
            className={cn(
              'inline-flex size-11 items-center justify-center rounded-md text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus',
              selected && 'bg-surface text-foreground shadow-card'
            )}
            key={value}
            onClick={() => applyAppearance(value)}
            role="radio"
            title={label}
            type="button"
          >
            <Icon aria-hidden="true" size={16} />
          </button>
        );
      })}
    </div>
  );
};
