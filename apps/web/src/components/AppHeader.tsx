import Link from 'next/link';
import { Plus } from 'lucide-react';
import { BrandLockup, Button } from '@ecosuitability/ui';
import { AccountControl } from './AccountControl';
import { HeaderMenu } from './HeaderMenu';
import { ThemeControl } from './ThemeControl';
import type { NavLink } from './nav-link';

const links: readonly NavLink[] = [
  { href: '/methodology', label: 'Methodology' },
  { href: '/help', label: 'Help' },
];

export const AppHeader: React.FC = () => (
  <header className="shrink-0 border-b border-border bg-surface">
    <div className="flex min-h-header items-center justify-between gap-3 px-4 sm:px-6">
      <Link
        aria-label="EcoSuitability home"
        className="flex min-h-11 min-w-0 items-center rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
        href="/"
      >
        <BrandLockup layout="app-bar" />
      </Link>
      <div className="flex items-center gap-1.5 sm:gap-2">
        <nav aria-label="Primary" className="hidden items-center gap-1 md:flex">
          {links.map(({ href, label }) => (
            <Link
              className="inline-flex min-h-11 items-center rounded-lg px-3 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
              href={href}
              key={href}
            >
              {label}
            </Link>
          ))}
        </nav>
        <ThemeControl className="hidden md:inline-flex" />
        <AccountControl />
        <Button asChild>
          <Link aria-label="New analysis" href="/analyses/new">
            <Plus aria-hidden="true" size={16} />
            <span className="hidden sm:inline">New analysis</span>
          </Link>
        </Button>
        <HeaderMenu links={links} />
      </div>
    </div>
  </header>
);
