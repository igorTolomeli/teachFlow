export function PageHeader({
  eyebrow,
  title,
  description,
}: {
  eyebrow?: string;
  title: string;
  description?: string;
}) {
  return (
    <header className="mb-6 flex flex-col gap-1.5 lg:mb-8">
      {eyebrow && (
        <p className="text-overline text-muted-foreground first-letter:uppercase">{eyebrow}</p>
      )}
      <h1 className="text-title sm:text-display">{title}</h1>
      {description && <p className="text-muted-foreground">{description}</p>}
    </header>
  );
}
