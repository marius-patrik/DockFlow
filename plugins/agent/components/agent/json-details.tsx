import { ChevronRight } from '@dockflow/lib/components/AnimatedIcon';

export function JsonDetails({ label, value }: { label: string; value: unknown }) {
  return (
    <details className="group rounded-md border border-border/70 bg-muted/30 px-2.5 py-1.5 text-xs">
      <summary className="flex cursor-pointer items-center gap-1 font-medium text-muted-foreground select-none">
        <ChevronRight className="size-3.5 transition-transform group-open:rotate-90" />
        {label}
      </summary>
      <pre className="mt-1.5 max-h-72 overflow-auto font-mono text-caption leading-prose whitespace-pre-wrap break-words">
        {JSON.stringify(value, null, 2)}
      </pre>
    </details>
  );
}
