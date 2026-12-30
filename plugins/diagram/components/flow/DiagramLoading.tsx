import { Skeleton } from '@dockflow/lib/components/ui/skeleton';

/** Shared diagram-shaped loading state (visual editor + preview render). */
export function DiagramLoading({ label }: { label: string }) {
  return (
    <div
      className="flex w-2/3 max-w-sm flex-col items-center gap-3"
      role="status"
      aria-label={label}
    >
      <Skeleton className="h-10 w-40" />
      <Skeleton className="h-6 w-px" />
      <div className="flex w-full justify-center gap-6">
        <Skeleton className="h-10 w-32" />
        <Skeleton className="h-10 w-32" />
      </div>
      <p className="text-sm text-muted-foreground">{label}</p>
    </div>
  );
}
