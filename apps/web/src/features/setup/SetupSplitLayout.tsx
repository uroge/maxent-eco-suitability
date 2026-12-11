import type { ReactNode } from 'react';

type SetupSplitLayoutProps = {
  children: ReactNode;
  rail: ReactNode;
};

// Main content beside a sticky readiness rail; the rail stacks below on narrow screens.
export const SetupSplitLayout: React.FC<SetupSplitLayoutProps> = ({ children, rail }) => (
  <div className="flex flex-wrap items-start gap-8">
    <div className="flex min-w-0 flex-[999_1_34rem] flex-col gap-6">{children}</div>
    <aside className="flex flex-[1_1_18rem] flex-col gap-3 lg:sticky lg:top-0">{rail}</aside>
  </div>
);
