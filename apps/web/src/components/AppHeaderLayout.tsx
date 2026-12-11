import type { ReactNode } from 'react';
import { AppHeader } from './AppHeader';

type AppHeaderLayoutProps = {
  children: ReactNode;
};

export const AppHeaderLayout: React.FC<AppHeaderLayoutProps> = ({ children }) => (
  <>
    <AppHeader />
    <div className="min-h-0 flex-1 overflow-hidden">{children}</div>
  </>
);
