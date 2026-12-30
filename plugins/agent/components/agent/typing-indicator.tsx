/** Three-dot typing indicator (Assistant waiting/working, submitted agent). */
export function TypingIndicator({ label }: { label: string }) {
  return (
    <div className="flex items-center gap-2 text-sm text-muted-foreground" role="status">
      <span className="flex gap-1" aria-hidden="true">
        {[0, 1, 2].map((index) => (
          <span
            key={index}
            className="size-1.5 animate-pulse rounded-full bg-muted-foreground/70"
            style={{ animationDelay: `${index * 200}ms` }}
          />
        ))}
      </span>
      {label}
    </div>
  );
}
