import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Minus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Copy,
  GitBranch,
  GitCommitHorizontal,
  Plus,
  RefreshCw,
} from '@/components/AnimatedIcon';
import { isUnauthorized, PanelEmpty, SignInRequired } from '@/components/PanelStates';
import { Tip } from '@/components/Tip';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuSeparator,
  ContextMenuTrigger,
} from '@/components/ui/context-menu';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Separator } from '@/components/ui/separator';
import { Skeleton } from '@/components/ui/skeleton';
import { Textarea } from '@/components/ui/textarea';
import { toast } from '@/components/ui/toast';
import type { DensityVariant } from '@/components/WorkspaceSearch';
import { useSession } from '@/lib/auth-client';
import { writeClipboardText } from '@/lib/clipboard';
import { FileTypeIcon } from '@/lib/file-icons';
import { confirmDestructiveEnabled } from '@/lib/settings';
import { useTRPC } from '@/lib/trpc';
import { cn } from '@/lib/utils';
import { useAppStore } from '@/store/app-store';

export interface GitDiffSelection {
  path: string;
  staged: boolean;
  untracked?: boolean;
}

type ChangeKind = 'staged' | 'unstaged' | 'untracked';

/**
 * Pending diff request for the Git panel: the sidebar Source Control view
 * parks the selection here and opens the panel, which consumes it on
 * mount (or via the broadcast when already open) — same pattern as the
 * editor line-reveal request in lib/outline.ts.
 */
export const GIT_DIFF_EVENT = 'dockflow:git-diff';
let pendingDiff: GitDiffSelection | null = null;

export function requestGitDiff(selection: GitDiffSelection): void {
  pendingDiff = selection;
  window.dispatchEvent(new CustomEvent<GitDiffSelection>(GIT_DIFF_EVENT, { detail: selection }));
}

export function consumePendingGitDiff(): GitDiffSelection | null {
  const selection = pendingDiff;
  pendingDiff = null;
  return selection;
}

/**
 * Unified Source Control: ONE component behind the Git tab
 * (density="comfortable", diff pane beside it) and the sidebar Source
 * Control view (density="compact"). Branch + refresh, staged/changes/
 * untracked groups, stage/unstage/discard, commit box, context menu
 * (open diff/file, stage, discard, copy path); recent commits only in
 * the comfortable variant. Row click reports the diff selection to the
 * caller (tab: show diff; sidebar: open the Git tab on that diff).
 */
export function SourceControl({
  density = 'comfortable',
  selected,
  onSelect,
  commitMessage,
  onCommitMessageChange,
  onCommitted,
}: {
  density?: DensityVariant;
  selected: GitDiffSelection | null;
  onSelect: (selection: GitDiffSelection) => void;
  commitMessage?: string;
  onCommitMessageChange?: (message: string) => void;
  onCommitted?: () => void;
}) {
  const compact = density === 'compact';
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const { data: session } = useSession();
  const openFile = useAppStore((state) => state.openFile);
  const [internalMessage, setInternalMessage] = useState('');
  const message = commitMessage ?? internalMessage;
  const setMessage = onCommitMessageChange ?? setInternalMessage;
  const [discardTarget, setDiscardTarget] = useState<{
    path: string;
    kind: ChangeKind;
  } | null>(null);

  const enabled = Boolean(session);
  const status = useQuery({ ...trpc.git.status.queryOptions(), enabled });
  const log = useQuery({
    ...trpc.git.log.queryOptions({ limit: 20 }),
    enabled: enabled && !compact,
  });

  const invalidateGit = async () => {
    await queryClient.invalidateQueries({
      predicate: (query) => Array.isArray(query.queryKey[0]) && query.queryKey[0][0] === 'git',
    });
  };
  const onError = (error: { message: string }) =>
    toast.add({ title: 'Git operation failed', description: error.message });
  const mutationOptions = { onSuccess: invalidateGit, onError };

  const stage = useMutation(trpc.git.stage.mutationOptions(mutationOptions));
  const unstage = useMutation(trpc.git.unstage.mutationOptions(mutationOptions));
  const discard = useMutation(
    trpc.git.discard.mutationOptions({
      onSuccess: async () => {
        setDiscardTarget(null);
        await invalidateGit();
      },
      onError,
    }),
  );
  const commit = useMutation(
    trpc.git.commit.mutationOptions({
      onSuccess: async () => {
        setMessage('');
        onCommitted?.();
        toast.add({ title: 'Committed' });
        await invalidateGit();
      },
      onError,
    }),
  );

  if (!session || isUnauthorized(status.error)) {
    return compact ? (
      <p className="px-2 py-1 text-xs text-muted-foreground">Sign in for source control.</p>
    ) : (
      <SignInRequired />
    );
  }
  if (status.isPending) {
    return (
      <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-2 p-2">
        <Skeleton className="h-5 w-2/3" />
        <Skeleton className="h-4 w-1/2" />
        <Skeleton className="h-4 w-3/4" />
        <Skeleton className="h-4 w-2/3" />
      </div>
    );
  }
  if (status.isError) {
    return compact ? (
      <p className="px-2 py-1 text-xs text-muted-foreground">
        No git repository. {status.error.message}
      </p>
    ) : (
      <PanelEmpty
        icon={<GitBranch />}
        title="No git repository"
        description={status.error.message}
      />
    );
  }

  const { branch, ahead, behind, staged, unstaged, untracked } = status.data;
  const changedCount = staged.length + unstaged.length + untracked.length;
  const busy = stage.isPending || unstage.isPending || discard.isPending;

  const requestDiscard = (path: string, kind: ChangeKind) => {
    if (confirmDestructiveEnabled()) {
      setDiscardTarget({ path, kind });
    } else {
      discard.mutate({ paths: [path], mode: kind === 'unstaged' ? 'worktree' : kind });
    }
  };

  const rowMenu = (path: string, kind: ChangeKind) => (
    <ContextMenuContent>
      <ContextMenuItem
        onClick={() =>
          onSelect({ path, staged: kind === 'staged', untracked: kind === 'untracked' })
        }
      >
        Open diff
      </ContextMenuItem>
      <ContextMenuItem onClick={() => openFile(path)}>Open file</ContextMenuItem>
      <ContextMenuSeparator />
      {kind === 'staged' ? (
        <ContextMenuItem onClick={() => unstage.mutate({ paths: [path] })}>
          <Minus /> Unstage
        </ContextMenuItem>
      ) : (
        <ContextMenuItem onClick={() => stage.mutate({ paths: [path] })}>
          <Plus /> Stage
        </ContextMenuItem>
      )}
      <ContextMenuItem onClick={() => void writeClipboardText(path, { source: 'File path' })}>
        <Copy /> Copy path
      </ContextMenuItem>
      <ContextMenuSeparator />
      <ContextMenuItem variant="destructive" onClick={() => requestDiscard(path, kind)}>
        <Trash2 /> {kind === 'untracked' ? 'Delete untracked file' : 'Discard changes'}
      </ContextMenuItem>
    </ContextMenuContent>
  );

  const changeRow = (path: string, statusLabel: string, kind: ChangeKind) => {
    const active = selected?.path === path && selected.staged === (kind === 'staged');
    const name = path.split('/').pop() ?? path;
    const dir = path.slice(0, path.length - name.length).replace(/\/$/, '');
    return (
      <ContextMenu key={`${kind}-${path}`}>
        <ContextMenuTrigger
          render={
            <div
              data-highlight-active={active || undefined}
              className={cn(
                'group flex w-full min-w-0 items-center gap-1 rounded-md px-1.5 hover:bg-accent',
                compact ? 'py-0.5' : 'py-1',
                active && 'bg-accent text-accent-foreground',
              )}
            >
              <button
                type="button"
                className={cn(
                  'flex min-w-0 flex-1 items-center gap-1.5 text-left',
                  compact ? 'text-[13px]' : 'text-sm',
                )}
                onClick={() =>
                  onSelect({ path, staged: kind === 'staged', untracked: kind === 'untracked' })
                }
                onDoubleClick={() => openFile(path)}
              >
                <FileTypeIcon name={name} />
                <span className="min-w-0 truncate">{compact ? name : path}</span>
                {compact && dir ? (
                  <span className="min-w-0 truncate text-[11px] text-muted-foreground">{dir}</span>
                ) : null}
                <Badge variant="outline" className="ml-auto shrink-0 px-1 font-mono text-[10px]">
                  {statusLabel}
                </Badge>
              </button>
              <Tip content={kind === 'staged' ? 'Unstage' : 'Stage'}>
                <Button
                  size="icon"
                  variant="ghost"
                  className="size-6 shrink-0 opacity-0 group-hover:opacity-100 focus-visible:opacity-100"
                  aria-label={`${kind === 'staged' ? 'Unstage' : 'Stage'} ${path}`}
                  disabled={busy}
                  onClick={() =>
                    kind === 'staged'
                      ? unstage.mutate({ paths: [path] })
                      : stage.mutate({ paths: [path] })
                  }
                >
                  {kind === 'staged' ? (
                    <Minus className="size-3.5" />
                  ) : (
                    <Plus className="size-3.5" />
                  )}
                </Button>
              </Tip>
            </div>
          }
        />
        {rowMenu(path, kind)}
      </ContextMenu>
    );
  };

  const section = (
    title: string,
    count: number,
    action: React.ReactNode,
    children: React.ReactNode,
  ) => (
    <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-0.5">
      <div className="flex min-w-0 items-center gap-2 px-1.5 pt-2">
        <p className="min-w-0 truncate text-[11px] font-medium tracking-wide text-muted-foreground uppercase">
          {title} ({count})
        </p>
        <div className="ml-auto shrink-0">{action}</div>
      </div>
      {count === 0 ? (
        <p className="px-1.5 py-0.5 text-xs text-muted-foreground">Nothing here.</p>
      ) : (
        children
      )}
    </div>
  );

  const groupAction = (label: string, onClick: () => void) => (
    <Button
      size="sm"
      variant="ghost"
      className="h-6 px-1.5 text-xs"
      disabled={busy}
      onClick={onClick}
    >
      {label}
    </Button>
  );

  return (
    <div className="flex h-full min-h-0 w-full min-w-0 flex-col">
      <div className="flex w-full min-w-0 shrink-0 items-center gap-1.5 px-1.5 pt-1 text-xs">
        <GitBranch className="size-3.5 shrink-0" />
        <span className="min-w-0 truncate font-medium">{branch}</span>
        {ahead > 0 ? (
          <span className="flex shrink-0 items-center text-muted-foreground">
            <ArrowUp className="size-3" />
            {ahead}
          </span>
        ) : null}
        {behind > 0 ? (
          <span className="flex shrink-0 items-center text-muted-foreground">
            <ArrowDown className="size-3" />
            {behind}
          </span>
        ) : null}
        <Badge variant="secondary" className="shrink-0 px-1.5 text-[10px]">
          {changedCount > 0 ? `${changedCount} changed` : 'clean'}
        </Badge>
        <Tip content="Refresh source control">
          <Button
            size="icon"
            variant="ghost"
            className="ml-auto size-6 shrink-0"
            aria-label="Refresh source control"
            disabled={status.isFetching}
            onClick={() => void invalidateGit()}
          >
            <RefreshCw className={cn('size-3.5', status.isFetching && 'animate-spin')} />
          </Button>
        </Tip>
      </div>

      <ScrollArea className="min-h-0 min-w-0 flex-1">
        <div className="min-w-0 p-1">
          {section(
            'Staged',
            staged.length,
            staged.length > 0
              ? groupAction('Unstage all', () =>
                  unstage.mutate({ paths: staged.map((item) => item.path) }),
                )
              : null,
            staged.map((item) => changeRow(item.path, item.status, 'staged')),
          )}
          {section(
            'Changes',
            unstaged.length,
            unstaged.length > 0
              ? groupAction('Stage all', () =>
                  stage.mutate({ paths: unstaged.map((item) => item.path) }),
                )
              : null,
            unstaged.map((item) => changeRow(item.path, item.status, 'unstaged')),
          )}
          {section(
            'Untracked',
            untracked.length,
            untracked.length > 0
              ? groupAction('Stage all', () => stage.mutate({ paths: untracked }))
              : null,
            untracked.map((path) => changeRow(path, '?', 'untracked')),
          )}

          <Separator className="my-2" />
          <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-1.5 px-1 pb-1">
            <Textarea
              value={message}
              onChange={(event) => setMessage(event.target.value)}
              placeholder="Commit message…"
              rows={compact ? 2 : 3}
              className={compact ? 'text-[13px]' : undefined}
              onKeyDown={(event) => {
                if ((event.metaKey || event.ctrlKey) && event.key === 'Enter') {
                  if (message.trim() && staged.length > 0) {
                    commit.mutate({ message: message.trim() });
                  }
                }
              }}
            />
            <Button
              size="sm"
              className="h-7"
              disabled={!message.trim() || staged.length === 0 || commit.isPending}
              onClick={() => commit.mutate({ message: message.trim() })}
            >
              <GitCommitHorizontal className="size-3.5" />
              Commit{staged.length > 0 ? ` ${staged.length} file(s)` : ''}
            </Button>
          </div>

          {!compact ? (
            <>
              <Separator className="my-2" />
              <p className="px-1.5 text-[11px] font-medium tracking-wide text-muted-foreground uppercase">
                Recent commits
              </p>
              <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-0.5 p-1">
                {log.isPending ? (
                  <Skeleton className="h-16 w-full" />
                ) : log.isError ? (
                  <p className="px-1.5 text-xs text-destructive">{log.error.message}</p>
                ) : (
                  log.data.commits.map((item) => (
                    <div key={item.hash} className="min-w-0 rounded-md px-2 py-1.5 hover:bg-accent">
                      <p className="truncate text-sm">{item.message}</p>
                      <p className="text-xs text-muted-foreground">
                        <span className="font-mono">{item.shortHash}</span> · {item.author} ·{' '}
                        {new Date(item.date).toLocaleDateString()}
                      </p>
                    </div>
                  ))
                )}
              </div>
            </>
          ) : null}
        </div>
      </ScrollArea>

      <Dialog
        open={discardTarget !== null}
        onOpenChange={(open) => !open && setDiscardTarget(null)}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {discardTarget?.kind === 'untracked' ? 'Delete untracked file?' : 'Discard changes?'}
            </DialogTitle>
            <DialogDescription>
              {discardTarget?.kind === 'untracked'
                ? `${discardTarget.path} will be deleted from disk. This cannot be undone.`
                : discardTarget?.kind === 'staged'
                  ? `Staged and working-tree changes to ${discardTarget.path} will be discarded, restoring the HEAD version. This cannot be undone.`
                  : `Working-tree changes to ${discardTarget?.path} will be discarded${' '}(any staged copy is kept). This cannot be undone.`}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setDiscardTarget(null)}>
              Cancel
            </Button>
            <Button
              variant="destructive"
              disabled={discard.isPending}
              onClick={() =>
                discardTarget &&
                discard.mutate({
                  paths: [discardTarget.path],
                  mode: discardTarget.kind === 'unstaged' ? 'worktree' : discardTarget.kind,
                })
              }
            >
              {discardTarget?.kind === 'untracked' ? 'Delete' : 'Discard'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
