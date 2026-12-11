import type { ReactNode } from 'react';
import { AppHeaderLayout } from '@/components/AppHeaderLayout';

type LayoutProps = {
  children: ReactNode;
};

export default function Layout({ children }: LayoutProps) {
  return <AppHeaderLayout>{children}</AppHeaderLayout>;
}
