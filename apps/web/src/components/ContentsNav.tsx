type ContentsNavProps = {
  sections: ReadonlyArray<{ id: string; title: string }>;
};

// The on-page contents list: inline above the text on phones, sticky beside it on desktop.
export const ContentsNav: React.FC<ContentsNavProps> = ({ sections }) => (
  <nav
    aria-label="On this page"
    className="rounded-xl border border-border bg-surface p-4 lg:sticky lg:top-24 lg:border-0 lg:bg-transparent lg:p-0"
  >
    <p className="text-label uppercase text-muted-foreground">On this page</p>
    <ol className="mt-3 space-y-1 border-l border-border">
      {sections.map(({ id, title }) => (
        <li key={id}>
          <a
            className="-ml-px flex min-h-11 items-center border-l-2 border-transparent pl-3 text-sm text-muted-foreground transition-colors hover:border-primary hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
            href={`#${id}`}
          >
            {title}
          </a>
        </li>
      ))}
    </ol>
  </nav>
);
