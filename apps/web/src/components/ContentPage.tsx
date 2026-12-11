import type { ReactNode } from 'react';
import { cn } from '@ecosuitability/ui';
import { AppHeader } from './AppHeader';
import { ContentsNav } from './ContentsNav';

type ContentSection = {
  content: ReactNode;
  id: string;
  title: string;
};

type ContentPageProps = {
  eyebrow: string;
  intro: string;
  sections: readonly ContentSection[];
  title: string;
};

// Pages with this many sections or more get an on-page contents list.
const contentsThreshold = 4;

// Field-guide prose: comfortable measure, styled sub-headings, lists, links and inline code.
const proseClasses = [
  'max-w-[68ch] space-y-4 text-body text-foreground',
  '[&_h3]:mt-6 [&_h3]:text-heading-3',
  '[&_ul]:list-disc [&_ol]:list-decimal [&_ol]:pl-5 [&_ul]:pl-5 [&_li]:mt-1.5 [&_li]:marker:text-muted-foreground',
  '[&_a]:font-medium [&_a]:text-primary [&_a]:underline [&_a]:decoration-primary/40 [&_a]:underline-offset-4 [&_a:hover]:decoration-primary',
  '[&_code]:rounded-sm [&_code]:bg-muted [&_code]:px-1.5 [&_code]:py-0.5 [&_code]:font-mono [&_code]:text-data',
].join(' ');

export const ContentPage: React.FC<ContentPageProps> = ({ eyebrow, intro, sections, title }) => {
  const showContents = sections.length >= contentsThreshold;

  return (
    <div className="min-h-screen bg-background">
      <AppHeader />
      <main className="mx-auto max-w-6xl px-6 py-12 sm:px-10 sm:py-16">
        <header className="max-w-3xl">
          <p className="text-label uppercase text-eyebrow">{eyebrow}</p>
          <h1 className="mt-3 text-balance font-serif text-heading-1 font-normal sm:text-[3rem] sm:leading-[1.1]">
            {title}
          </h1>
          <p className="mt-5 max-w-[60ch] text-lg leading-8 text-muted-foreground">{intro}</p>
        </header>
        <div
          className={cn(
            'mt-12 grid gap-10',
            showContents && 'lg:grid-cols-[13rem_minmax(0,1fr)] lg:gap-16'
          )}
        >
          {showContents ? (
            <div>
              <ContentsNav sections={sections} />
            </div>
          ) : null}
          <div className="divide-y divide-border">
            {sections.map(({ content, id, title: sectionTitle }) => (
              <section
                aria-labelledby={`${id}-heading`}
                className="scroll-mt-24 py-8 first:pt-0"
                id={id}
                key={id}
              >
                <h2 className="font-serif text-heading-2 font-normal" id={`${id}-heading`}>
                  {sectionTitle}
                </h2>
                <div className={cn('mt-4', proseClasses)}>{content}</div>
              </section>
            ))}
          </div>
        </div>
      </main>
    </div>
  );
};
