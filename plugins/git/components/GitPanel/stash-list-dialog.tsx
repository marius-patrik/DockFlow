import { Button } from '@dockflow/lib/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@dockflow/lib/components/ui/dialog';
import { Skeleton } from '@dockflow/lib/components/ui/skeleton';
import { toast } from '@dockflow/lib/components/ui/toast';
import { useTRPC } from '@dockflow/lib/trpc';
import { useMutation, useQuery } from '@tanstack/react-query';
import { useInvalidateGit } from './GitDialogs-use-invalidate-git';

export function StashListDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const trpc = useTRPC();
  const invalidateGit = useInvalidateGit();
  const stashes = useQuery({ ...trpc.git.stashList.queryOptions(), enabled: open });
  const onError = (error: { message: string }) =>
    toast.add({ title: 'Stash action failed', description: error.message });
  const options = {
    onSuccess: async (data: { output: string }) => {
      toast.add({ title: 'Stash', description: data.output });
      await invalidateGit();
      await stashes.refetch();
    },
    onError,
  };
  const apply = useMutation(trpc.git.stashApply.mutationOptions(options));
  const pop = useMutation(trpc.git.stashPop.mutationOptions(options));
  const drop = useMutation(trpc.git.stashDrop.mutationOptions(options));
  const busy = apply.isPending || pop.isPending || drop.isPending;
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Stashes</DialogTitle>
          <DialogDescription>
            Apply keeps the stash, pop applies and removes it, drop deletes it.
          </DialogDescription>
        </DialogHeader>
        <div className="grid max-h-80 gap-1 overflow-y-auto">
          {stashes.isPending ? (
            <Skeleton className="h-16" />
          ) : stashes.isError ? (
            <p className="text-xs text-destructive">{stashes.error.message}</p>
          ) : stashes.data.stashes.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              No stashes. Stash changes from the Source Control menu to park work in progress.
            </p>
          ) : (
            stashes.data.stashes.map((stash) => (
              <div
                key={stash.index}
                className="flex min-w-0 items-center gap-1.5 rounded-md border border-border px-2 py-1.5"
              >
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm">{stash.message}</span>
                  <span className="block font-mono text-caption text-muted-foreground">
                    {`stash@{${stash.index}}`}
                    {stash.branch ? ` · ${stash.branch}` : ''}
                  </span>
                </span>
                <Button
                  size="sm"
                  variant="outline"
                  className="h-6 px-1.5 text-xs"
                  disabled={busy}
                  onClick={() => apply.mutate({ index: stash.index })}
                >
                  Apply
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  className="h-6 px-1.5 text-xs"
                  disabled={busy}
                  onClick={() => pop.mutate({ index: stash.index })}
                >
                  Pop
                </Button>
                <Button
                  size="sm"
                  variant="destructive"
                  className="h-6 px-1.5 text-xs"
                  disabled={busy}
                  onClick={() => drop.mutate({ index: stash.index })}
                >
                  Drop
                </Button>
              </div>
            ))
          )}
        </div>
        <DialogFooter>
          <Button variant="ghost" onClick={() => onOpenChange(false)}>
            Close
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
