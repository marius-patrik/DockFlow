/** Titled settings section card (repository admin surfaces). */
export function SettingsSection({
  title,
  description,
  children,
}: {
  title: string;
  description?: string | undefined;
  children: React.ReactNode;
}) {
  return (
    <section className="rounded-md border border-border">
      <header className="border-b border-border bg-muted/40 px-3 py-2">
        <h3 className="text-sm font-medium">{title}</h3>
        {description ? <p className="text-xs text-muted-foreground">{description}</p> : null}
      </header>
      <div className="grid gap-2 px-3 py-2">{children}</div>
    </section>
  );
}
