import { Skeleton } from '@dockflow/lib/components/ui/skeleton';

export function Loading() {
  return (
    <div className="grid gap-2 p-3">
      <Skeleton className="h-5 w-1/2" />
      <Skeleton className="h-16 w-full" />
      <Skeleton className="h-16 w-full" />
    </div>
  );
}
