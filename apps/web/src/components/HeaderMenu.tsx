'use client';

import Link from 'next/link';
import { Menu, X } from 'lucide-react';
import {
  Dialog,
  DialogClose,
  DialogDescription,
  DialogTitle,
  DialogTrigger,
  IconButton,
  SheetContent,
} from '@ecosuitability/ui';
import { ThemeControl } from './ThemeControl';
import type { NavLink } from './nav-link';

type HeaderMenuProps = {
  links: readonly NavLink[];
};

export const HeaderMenu: React.FC<HeaderMenuProps> = ({ links }) => (
  <Dialog>
    <DialogTrigger asChild>
      <IconButton className="md:hidden" label="Open menu">
        <Menu aria-hidden="true" size={18} />
      </IconButton>
    </DialogTrigger>
    <SheetContent>
      <DialogTitle>Menu</DialogTitle>
      <DialogDescription className="sr-only">Site navigation and appearance</DialogDescription>
      <DialogClose asChild>
        <IconButton className="absolute right-3 top-3" label="Close menu">
          <X aria-hidden="true" size={18} />
        </IconButton>
      </DialogClose>
      <nav aria-label="Mobile navigation" className="mt-6 grid gap-1">
        {links.map(({ href, label }) => (
          <DialogClose asChild key={href}>
            <Link
              className="flex min-h-11 items-center rounded-lg px-3 text-sm font-medium text-foreground hover:bg-muted"
              href={href}
            >
              {label}
            </Link>
          </DialogClose>
        ))}
      </nav>
      <div className="mt-6 flex items-center justify-between border-t border-border pt-5">
        <span className="text-sm font-medium">Theme</span>
        <ThemeControl />
      </div>
    </SheetContent>
  </Dialog>
);
