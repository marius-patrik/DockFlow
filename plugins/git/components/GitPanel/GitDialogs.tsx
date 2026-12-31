/**
 * Source Control dialogs: stash list (apply/pop/drop) and the
 * interactive-rebase planner (pick/drop/squash/reword over the last
 * commits). Server does the git work; these collect intent only.
 */

import { ChoiceSelect } from '@dockflow/lib/components/choice-select';
import { Button } from '@dockflow/lib/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@dockflow/lib/components/ui/dialog';
import { Input } from '@dockflow/lib/components/ui/input';
import { Skeleton } from '@dockflow/lib/components/ui/skeleton';
import { toast } from '@dockflow/lib/components/ui/toast';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import type { RebaseAction } from '../../functions/git/build-rebase-todo';
import { getGitHost } from '../git-host/get-git-host';

function useInvalidateGit() {
  const queryClient = useQueryClient();
  return async () => {
    await queryClient.invalidateQueries({
      predicate: (query) => Array.isArray(query.queryKey[0]) && query.queryKey[0][0] === 'git',
    });
  };
}

export function StashListDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const trpc = getGitHost().useGitApi();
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

export interface RebaseRow {
  hash: string;
  shortHash: string;
  message: string;
  action: RebaseAction;
  reword: string;
}

export function RebaseDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const trpc = getGitHost().useGitApi();
  const invalidateGit = useInvalidateGit();
  const log = useQuery({ ...trpc.git.log.queryOptions({ limit: 10 }), enabled: open });
  const [rows, setRows] = useState<RebaseRow[] | null>(null);
  const [prevOpen, setPrevOpen] = useState(open);
  if (prevOpen !== open) {
    setPrevOpen(open);
    if (open) setRows(null);
  }
  const effectiveRows: RebaseRow[] =
    rows ??
    [...(log.data?.commits ?? [])].reverse().map((commit) => ({
      hash: commit.hash,
      shortHash: commit.shortHash,
      message: commit.message,
      action: 'pick' as RebaseAction,
      reword: commit.message,
    }));
  const rebase = useMutation(
    trpc.git.interactiveRebase.mutationOptions({
      onSuccess: async () => {
        toast.add({ title: 'Rebase complete', description: 'History rewritten as planned.' });
        onOpenChange(false);
        await invalidateGit();
      },
      onError: (error) => toast.add({ title: 'Rebase failed', description: error.message }),
    }),
  );
  const updateRow = (hash: string, patch: Partial<RebaseRow>) =>
    setRows(effectiveRows.map((row) => (row.hash === hash ? { ...row, ...patch } : row)));
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Interactive rebase</DialogTitle>
          <DialogDescription>
            Plan the last {effectiveRows.length} commits, oldest first. This rewrites history —
            avoid rebasing commits already pushed and shared. The working tree must be clean; a
            conflict aborts with history unchanged.
          </DialogDescription>
        </DialogHeader>
        <div className="grid max-h-96 gap-1 overflow-y-auto">
          {log.isPending ? (
            <Skeleton className="h-24" />
          ) : effectiveRows.length === 0 ? (
            <p className="text-sm text-muted-foreground">No commits to rebase yet.</p>
          ) : (
            effectiveRows.map((row) => (
              <div
                key={row.hash}
                className="grid gap-1 rounded-md border border-border px-2 py-1.5"
              >
                <div className="flex min-w-0 items-center gap-1.5">
                  <span className="font-mono text-caption text-muted-foreground">
                    {row.shortHash}
                  </span>
                  <span className="min-w-0 flex-1 truncate text-sm">{row.message}</span>
                  <ChoiceSelect
                    aria-label={`Action for ${row.shortHash}`}
                    className="h-7 shrink-0 rounded-md border border-border bg-background px-1 text-xs"
                    value={row.action}
                    onValueChange={(event) =>
                      updateRow(row.hash, { action: event as RebaseAction })
                    }
                  >
                    <option value="pick">Pick</option>
                    <option value="reword">Reword</option>
                    <option value="squash">Squash into previous</option>
                    <option value="drop">Drop</option>
                  </ChoiceSelect>
                </div>
                {row.action === 'reword' ? (
                  <Input
                    value={row.reword}
                    aria-label={`New message for ${row.shortHash}`}
                    className="h-7 text-sm"
                    onChange={(event) => updateRow(row.hash, { reword: event.target.value })}
                  />
                ) : null}
              </div>
            ))
          )}
        </div>
        <DialogFooter>
          <Button variant="ghost" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button
            variant="destructive"
            disabled={rebase.isPending || effectiveRows.length === 0}
            onClick={() =>
              rebase.mutate({
                steps: effectiveRows.map((row) => ({
                  hash: row.hash,
                  action: row.action,
                  ...(row.action === 'reword' ? { message: row.reword.trim() } : {}),
                })),
              })
            }
          >
            {rebase.isPending ? 'Rebasing…' : 'Rebase'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
