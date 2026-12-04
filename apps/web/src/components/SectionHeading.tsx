// An eyebrow label above a Fraunces section heading.
type SectionHeadingProps = {
  children: React.ReactNode;
  eyebrow: string;
  id: string;
};

export const SectionHeading: React.FC<SectionHeadingProps> = ({ children, eyebrow, id }) => (
  <div>
    <p className="text-label uppercase text-eyebrow">{eyebrow}</p>
    <h2
      className="mt-3 max-w-[20ch] font-serif text-heading-2 font-normal sm:text-heading-1"
      id={id}
    >
      {children}
    </h2>
  </div>
);
