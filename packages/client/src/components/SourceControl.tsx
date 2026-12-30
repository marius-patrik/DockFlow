import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { cn } from 'cn';
import { Minus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  ArrowDown,
  ArrowUp,
  Copy,
  GitBranch,
  GitCommitHorizontal,
  Plus,
  RefreshCw,
} from '@/components/AnimatedIcon';
import { focusFormField } from '@/components/focus-form-field';
import { FormErrorSummary } from '@/components/form-error-summary';
import { FormRecoveredNotice } from '@/components/form-recovered-notice';
import { InlineAiAssist } from '@/components/InlineAiAssist';
import { isUnauthorized } from '@/components/is-unauthorized';
import { PanelEmpty } from '@/components/panel-empty';
import { RequiredMark } from '@/components/required-mark';
import { SignInRequired } from '@/components/sign-in-required';
import { GitHubSection } from '@/components/source-control/GitHubSection';
import { Tip } from '@/components/Tip';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Separator } from '@/components/ui/separator';
import { Skeleton } from '@/components/ui/skeleton';
import { Textarea } from '@/components/ui/textarea';
import { toast } from '@/components/ui/toast';
import { useFormRecovery } from '@/components/use-form-recovery';
import type { DensityVariant } from '@/components/WorkspaceSearch';
import { useSession } from '@/lib/auth-client';
import { fireAndForget } from '@/lib/caught-error/fire-and-forget';
import { writeClipboardText } from '@/lib/clipboard';
import { requestConfirm } from '@/lib/confirm/request-confirm';
import { ctxAttrs } from '@/lib/ctx-attrs';
import { getAccountLocale } from '@/lib/date-time/get-account-locale';
import { collectFormErrors } from '@/lib/form-errors/collect-form-errors';
import { firstFormErrorFieldId } from '@/lib/form-errors/first-form-error-field-id';
import { validateRequiredText } from '@/lib/form-errors/validate-required-text';
import { commitGraphLanes } from '@/lib/git/commit-graph-lanes';
import { validateCommitMessage } from '@/lib/git/validate-commit-message';
import type { GitDiffSelection } from '@/lib/git-diff-request';
import { applyOptimisticStage } from '@/lib/git-status/apply-optimistic-stage';
import { openPanel } from '@/lib/layout';
import { useContextActions } from '@/lib/use-context-actions';

export { consumePendingGitDiff } from '@/lib/consume-pending-git-diff';
export { GIT_DIFF_EVENT, type GitDiffSelection } from '@/lib/git-diff-request';

import { confirmDestructiveEnabled } from '@/lib/confirm-destructive-enabled';
import { FileTypeIcon } from '@/lib/file-type-icon';
import { celebrateMilestone } from '@/lib/panel-states/celebrate-milestone';
import type { ToolbarAction } from '@/lib/toolbar';
import { type RouterOutputs, useTRPC } from '@/lib/trpc';
import { useKeyCommand } from '@/lib/use-key-command';
import { useSetting } from '@/lib/use-setting';
import { useToolbarFocus } from '@/lib/use-toolbar-focus';
import { useAppStore } from '@/store/app-store';

type ChangeKind = 'staged' | 'unstaged' | 'untracked';

/** Untracked files are added (git add), not staged — label it so. */
const STAGE_VERB: Record<ChangeKind, string> = {
  staged: 'Unstage',
  unstaged: 'Stage',
  untracked: 'Add',
};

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
  density?: DensityVariant | undefined;
  selected: GitDiffSelection | null;
  onSelect: (selection: GitDiffSelection) => void;
  commitMessage?: string;
  onCommitMessageChange?: (message: string) => void;
  onCommitted?: () => void;
}) {
  const { t } = useTranslation();
  const compact = density === 'compact';
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const { data: session } = useSession();
  const openFile = useAppStore((state) => state.openFile);
  const [internalMessage, setInternalMessage] = useState('');
  const [commitSubmitted, setCommitSubmitted] = useState(false);
  const message = commitMessage ?? internalMessage;
  const setMessage = onCommitMessageChange ?? setInternalMessage;
  // Commit-message recovery (§12): a typed message survives reload/
  // crash with a notice; a successful commit clears it for good.
  const commitRecovery = useFormRecovery('commit-message', { message }, (recovered) => {
    if (recovered.message) setMessage(recovered.message);
  });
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

  const stage = useMutation(trpc.git.stage.mutationOptions());
  const unstage = useMutation(trpc.git.unstage.mutationOptions());

  /**
   * Optimistic stage/unstage (§10): lists move on click, reconcile
   * against the refetched status on settle, and roll back to the
   * pre-click snapshot with an explanation if git refuses.
   */
  const runStage = async (direction: 'stage' | 'unstage', paths: string[]): Promise<boolean> => {
    const statusKey = trpc.git.status.queryKey();
    await queryClient.cancelQueries({ queryKey: statusKey });
    const previous = queryClient.getQueryData<RouterOutputs['git']['status']>(statusKey);
    if (previous) {
      queryClient.setQueryData(statusKey, applyOptimisticStage(previous, paths, direction));
    }
    try {
      await (direction === 'stage' ? stage : unstage).mutateAsync({ paths });
      return true;
    } catch (error) {
      if (previous) queryClient.setQueryData(statusKey, previous);
      const verb = direction === 'stage' ? 'Stage' : 'Unstage';
      const names = paths.length === 1 ? paths[0] : `${paths.length} files`;
      toast.add({
        title: `${verb} failed — ${names} moved back`,
        description: error instanceof Error ? error.message : String(error),
      });
      return false;
    } finally {
      await invalidateGit();
    }
  };
  const restoreTrash = useMutation(
    trpc.files.trashRestore.mutationOptions({
      onSuccess: async () => {
        await invalidateGit();
        await queryClient.invalidateQueries(trpc.files.list.queryFilter());
      },
      onError,
    }),
  );
  const discard = useMutation(
    trpc.git.discard.mutationOptions({
      onSuccess: async (data) => {
        setDiscardTarget(null);
        await invalidateGit();
        if (data.trashIds.length === 0) return;
        const trashIds = data.trashIds;
        toast.add({
          title: t('dataLoss.discardSnapshot'),
          actionProps: {
            children: t('dataLoss.undo'),
            onClick: () => {
              for (const id of trashIds) restoreTrash.mutate({ id, overwrite: true });
            },
          },
        });
      },
      onError,
    }),
  );
  const smartCommit = useSetting<boolean>('git.enableSmartCommit') === true;
  const commitTemplate = useSetting<string>('git.commitTemplate');
  const historyGraph = useSetting<boolean>('git.historyGraph.enabled') !== false;
  const confirmSync = useSetting<boolean>('git.confirmSync') !== false;
  const amend = useMutation(
    trpc.git.amendCommit.mutationOptions({
      onSuccess: async () => {
        setMessage('');
        toast.successCopy({ done: 'Amended last commit' });
        await invalidateGit();
      },
      onError,
    }),
  );
  const undoCommit = useMutation(
    trpc.git.undoCommit.mutationOptions({
      onSuccess: async (data) => {
        setMessage(data.subject);
        toast.successCopy({
          done: 'Undid last commit',
          detail: 'Its changes are staged again; nothing was lost.',
        });
        await invalidateGit();
      },
      onError,
    }),
  );
  const pull = useMutation(trpc.git.pull.mutationOptions(mutationOptions));
  const push = useMutation(trpc.git.push.mutationOptions(mutationOptions));
  const commit = useMutation(
    trpc.git.commit.mutationOptions({
      onSuccess: async () => {
        commitRecovery.clear();
        setMessage('');
        setCommitSubmitted(false);
        onCommitted?.();
        if (
          !celebrateMilestone({
            id: 'first-commit',
            title: t('panelStates.firstCommitTitle'),
            description: t('panelStates.firstCommitBody'),
          })
        ) {
          toast.successCopy({
            done: 'Committed changes',
            detail: 'Push to share them with the remote',
          });
        }
        await invalidateGit();
      },
      onError,
    }),
  );

  const commitMessageId = `source-control-${density}-commit-message`;
  const commitButtonId = `source-control-${density}-commit`;
  const commitErrorsFor = (stagedCount: number, changedTotal: number) =>
    collectFormErrors([
      ...validateRequiredText(
        [{ fieldId: commitMessageId, label: 'Commit message', value: message }],
        t('formFieldRequired'),
      ),
      {
        fieldId: commitButtonId,
        label: 'Staged changes',
        message:
          stagedCount === 0 && !(smartCommit && changedTotal > 0)
            ? 'Stage at least one file to commit.'
            : null,
      },
    ]);
  const runCommit = async (stagedPaths: string[], allPaths: string[]) => {
    setCommitSubmitted(true);
    const first = firstFormErrorFieldId(commitErrorsFor(stagedPaths.length, allPaths.length));
    if (first) return focusFormField(first);
    const text = message.trim();
    if (stagedPaths.length === 0 && smartCommit && allPaths.length > 0) {
      if (!(await runStage('stage', allPaths))) return;
    }
    commit.mutate({ message: text });
  };
  const runSync = async () => {
    if (
      confirmSync &&
      !(await requestConfirm({
        title: t('confirmDialog.syncTitle'),
        description: t('confirmDialog.syncBody'),
        actionLabel: t('confirmDialog.sync'),
      }))
    )
      return;
    try {
      await pull.mutateAsync();
      await push.mutateAsync();
      toast.successCopy({
        done: 'Pulled and pushed changes',
        detail: 'Your branch matches the remote',
      });
    } catch {
      // mutationOptions onError already toasted.
    }
  };

  useKeyCommand({
    id: 'git.sync-command',
    label: 'Sync changes',
    category: 'Source Control',
    defaultBinding: '',
    handler: () => void runSync(),
  });

  const changeActions = (path: string, kind: ChangeKind): ToolbarAction[] => [
    {
      id: 'git.open-diff',
      label: 'Open diff',
      onSelect: () =>
        onSelect({ path, staged: kind === 'staged', untracked: kind === 'untracked' }),
    },
    { id: 'git.open-file', label: 'Open file', onSelect: () => openFile(path) },
    kind === 'staged'
      ? {
          id: 'git.unstage',
          label: 'Unstage',
          icon: Minus,
          separatorBefore: true,
          onSelect: () => void runStage('unstage', [path]),
        }
      : {
          id: 'git.stage',
          label: STAGE_VERB[kind],
          icon: Plus,
          separatorBefore: true,
          onSelect: () => void runStage('stage', [path]),
        },
    {
      id: 'git.copy-path',
      label: 'Copy path',
      icon: Copy,
      onSelect: () => void writeClipboardText(path, { source: 'File path' }),
    },
    {
      id: 'git.discard',
      label: kind === 'untracked' ? 'Delete untracked file' : 'Discard changes',
      icon: Trash2,
      destructive: true,
      separatorBefore: true,
      onSelect: () => {
        if (confirmDestructiveEnabled()) setDiscardTarget({ path, kind });
        else discard.mutate({ paths: [path], mode: kind === 'unstaged' ? 'worktree' : kind });
      },
    },
  ];

  useContextActions(['git-change'], (target) => {
    const path = target.payload.path;
    const kind = target.payload.kind as ChangeKind | undefined;
    if (!path || !kind) return null;
    return changeActions(path, kind);
  });

  // Selected change = global-toolbar target while the Git tab is active.
  useToolbarFocus(
    selected
      ? {
          panelId: 'git',
          key: `git-change:${selected.path}:${selected.staged ? 'staged' : selected.untracked ? 'untracked' : 'unstaged'}`,
          type: 'git-change',
          label: selected.path.split('/').pop() ?? selected.path,
          actions: changeActions(
            selected.path,
            selected.staged ? 'staged' : selected.untracked ? 'untracked' : 'unstaged',
          ),
        }
      : null,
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
      <div
        role="status"
        aria-label="Loading source control"
        className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-2 p-2"
      >
        <Skeleton className="h-5 w-2/3" />
        <Skeleton className="h-4 w-1/2" />
        <Skeleton className="h-4 w-3/4" />
        <Skeleton className="h-4 w-2/3" />
      </div>
    );
  }
  if (status.isError || (status.data && !status.data.isRepo)) {
    return compact ? (
      <p className="px-2 py-1 text-xs text-muted-foreground">No git repository.</p>
    ) : (
      <PanelEmpty
        kind="offline"
        title="No git repository"
        description="This workspace folder is not a git repository."
      >
        <div className="flex flex-wrap items-center justify-center gap-2">
          <Button size="sm" onClick={() => void status.refetch()}>
            Retry
          </Button>
          <Button size="sm" variant="outline" onClick={() => openPanel('files')}>
            Open Files
          </Button>
        </div>
      </PanelEmpty>
    );
  }

  const { branch, upstream, ahead, behind, staged, unstaged, untracked } = status.data;
  const changedCount = staged.length + unstaged.length + untracked.length;
  const busy = stage.isPending || unstage.isPending || discard.isPending;
  const commitErrors = commitSubmitted ? commitErrorsFor(staged.length, changedCount) : [];
  const messageError = commitErrors.find((error) => error.fieldId === commitMessageId);

  const changeRow = (path: string, statusLabel: string, kind: ChangeKind) => {
    const active = selected?.path === path && selected.staged === (kind === 'staged');
    const name = path.split('/').pop() ?? path;
    const dir = path.slice(0, path.length - name.length).replace(/\/$/, '');
    const stageVerb = STAGE_VERB[kind];
    return (
      <div
        key={`${kind}-${path}`}
        {...ctxAttrs('git-change', { path, kind, label: name })}
        data-highlight-active={active || undefined}
        className={cn(
          'group flex w-full min-w-0 items-center gap-1 rounded-md px-1.5 hover:bg-accent',
          compact ? 'py-0.5' : 'py-1',
        )}
      >
        {/* Filename first, directory muted after it: the directory is
            flex-1/min-w-0 so it truncates first and the filename stays
            visible (it only truncates when it alone exceeds the row).
            Full path in the tooltip, never native title=. */}
        <Tip
          content={<span className="font-mono text-caption break-all">{path}</span>}
          side="right"
        >
          <Button
            variant="plain"
            size="none"
            type="button"
            className={cn(
              'flex min-w-0 flex-1 items-center gap-1.5 text-start',
              compact ? 'text-sm' : 'text-sm',
            )}
            onClick={() =>
              onSelect({ path, staged: kind === 'staged', untracked: kind === 'untracked' })
            }
            onDoubleClick={() => openFile(path)}
          >
            <FileTypeIcon name={name} />
            <span className="min-w-0 shrink truncate">{name}</span>
            {dir ? (
              <span className="min-w-0 flex-1 truncate text-caption text-muted-foreground">
                {dir}
              </span>
            ) : null}
            <Badge variant="outline" className="ms-auto shrink-0 px-1 font-mono text-mini">
              {statusLabel}
            </Badge>
          </Button>
        </Tip>
        <Tip content={stageVerb}>
          <Button
            size="icon"
            variant="ghost"
            data-view-header-actions=""
            className="size-6 shrink-0 opacity-0 group-hover:opacity-100 focus-visible:opacity-100"
            aria-label={`${stageVerb} ${path}`}
            disabled={busy}
            onClick={() => void runStage(kind === 'staged' ? 'unstage' : 'stage', [path])}
          >
            {kind === 'staged' ? <Minus className="size-3.5" /> : <Plus className="size-3.5" />}
          </Button>
        </Tip>
      </div>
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
        <p className="min-w-0 truncate text-caption font-medium tracking-wide text-muted-foreground uppercase">
          {title} ({count})
        </p>
        <div className="ms-auto shrink-0">{action}</div>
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
        <Badge variant="secondary" className="shrink-0 px-1.5 text-mini">
          {changedCount > 0 ? `${changedCount} changed` : 'clean'}
        </Badge>
        <Tip content="Refresh source control">
          <Button
            size="icon"
            variant="ghost"
            className="ms-auto size-6 shrink-0"
            aria-label="Refresh source control"
            disabled={status.isFetching}
            onClick={() => void invalidateGit()}
          >
            <RefreshCw className={cn('size-3.5', status.isFetching && 'animate-spin')} />
          </Button>
        </Tip>
      </div>

      <ScrollArea className="min-h-0 min-w-0 flex-1">
        {/* pb-8: generous bottom padding inside the scroll content so
            the last row/commit is fully visible at max scroll instead
            of clipped mid-row at the panel's bottom edge. */}
        <div className="min-w-0 p-1 pb-8">
          {changedCount === 0 ? (
            <p className="mx-1 mt-1 rounded-md bg-accent/50 px-2 py-1.5 text-xs text-muted-foreground">
              Working tree clean — nothing to stage or commit.
            </p>
          ) : null}
          {section(
            'Staged',
            staged.length,
            staged.length > 0
              ? groupAction(
                  'Unstage all',
                  () =>
                    void runStage(
                      'unstage',
                      staged.map((item) => item.path),
                    ),
                )
              : null,
            staged.map((item) => changeRow(item.path, item.status, 'staged')),
          )}
          {section(
            'Changes',
            unstaged.length,
            unstaged.length > 0
              ? groupAction(
                  'Stage all',
                  () =>
                    void runStage(
                      'stage',
                      unstaged.map((item) => item.path),
                    ),
                )
              : null,
            unstaged.map((item) => changeRow(item.path, item.status, 'unstaged')),
          )}
          {section(
            'Untracked',
            untracked.length,
            untracked.length > 0
              ? groupAction('Add all', () => void runStage('stage', untracked))
              : null,
            untracked.map((path) => changeRow(path, '?', 'untracked')),
          )}

          <Button
            size="sm"
            variant="outline"
            className="h-7 w-full"
            disabled={pull.isPending || push.isPending}
            onClick={() => void runSync()}
          >
            Sync changes{ahead > 0 ? ` (↑${ahead})` : ''}
            {behind > 0 ? ` (↓${behind})` : ''}
          </Button>
          <GitHubSection branch={branch} upstream={upstream} ahead={ahead} />

          <Separator className="my-2" />
          <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-1.5 px-1 pb-1">
            <FormErrorSummary errors={commitErrors} />
            <FormRecoveredNotice
              restored={commitRecovery.restored}
              onDiscard={() => {
                commitRecovery.clear();
                setMessage('');
              }}
            />
            <div className="grid gap-1">
              <Label htmlFor={commitMessageId} className="text-xs">
                Commit message
                <RequiredMark />
              </Label>
              <Textarea
                id={commitMessageId}
                aria-required
                aria-invalid={messageError ? true : undefined}
                aria-describedby={messageError ? `${commitMessageId}-error` : undefined}
                value={message}
                onChange={(event) => setMessage(event.target.value)}
                placeholder="Commit message…"
                rows={compact ? 2 : 3}
                className={compact ? 'text-sm' : undefined}
                onKeyDown={(event) => {
                  if ((event.metaKey || event.ctrlKey) && event.key === 'Enter') {
                    fireAndForget(
                      'commit source control changes',
                      runCommit(
                        staged.map((entry) => entry.path),
                        [...unstaged.map((entry) => entry.path), ...untracked],
                      ),
                    );
                  }
                }}
              />
              <InlineAiAssist value={message} onAccept={setMessage} />
              {messageError ? (
                <p id={`${commitMessageId}-error`} className="text-xs text-destructive">
                  {messageError.message}
                </p>
              ) : null}
              {validateCommitMessage(message).warnings.map((warning) => (
                <p key={warning} className="text-xs text-warning">
                  {warning}
                </p>
              ))}
              <div className="flex items-center justify-between gap-2">
                <Button
                  variant="ghost"
                  size="default"
                  type="button"
                  className="rounded px-1 py-0.5 text-caption text-muted-foreground hover:bg-accent"
                  onClick={() =>
                    setMessage(
                      message.trim()
                        ? message
                        : (commitTemplate || 'type(scope): subject').replace(/\\n/g, '\n'),
                    )
                  }
                >
                  Insert template
                </Button>
                <span className="font-mono text-caption text-muted-foreground">
                  {(message.split('\n')[0] ?? '').length}/72
                </span>
              </div>
            </div>
            <Button
              id={commitButtonId}
              size="sm"
              className="h-7"
              disabled={commit.isPending}
              onClick={() =>
                void runCommit(
                  staged.map((entry) => entry.path),
                  [...unstaged.map((entry) => entry.path), ...untracked],
                )
              }
            >
              <GitCommitHorizontal className="size-3.5" />
              Commit
              {staged.length > 0
                ? ` ${staged.length} file(s)`
                : smartCommit && changedCount > 0
                  ? ` all ${changedCount} file(s)`
                  : ''}
            </Button>
            <div className="flex gap-1">
              <Button
                size="sm"
                variant="outline"
                className="h-7 flex-1"
                disabled={amend.isPending}
                onClick={() =>
                  amend.mutate(message.trim() ? { message: message.trim() } : undefined)
                }
              >
                {t('contextBus.amendCommit')}
              </Button>
              <Button
                size="sm"
                variant="outline"
                className="h-7 flex-1"
                disabled={undoCommit.isPending}
                onClick={async () => {
                  if (
                    confirmDestructiveEnabled() &&
                    !(await requestConfirm({
                      title: 'Undo last commit?',
                      description:
                        'The commit is removed and its changes return to the staged list. Nothing is deleted.',
                      actionLabel: 'Undo commit',
                    }))
                  )
                    return;
                  undoCommit.mutate();
                }}
              >
                {t('contextBus.undoCommit')}
              </Button>
            </div>
          </div>

          {!compact ? (
            <>
              <Separator className="my-2" />
              <p className="px-1.5 text-caption font-medium tracking-wide text-muted-foreground uppercase">
                Recent commits
              </p>
              <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-0.5 p-1">
                {log.isPending ? (
                  <Skeleton className="h-16 w-full" />
                ) : log.isError ? (
                  <p className="px-1.5 text-xs text-destructive">{log.error.message}</p>
                ) : log.data.commits.length === 0 ? (
                  <p className="px-1.5 text-xs text-muted-foreground">
                    No commits yet. Stage files and make the first commit above.
                  </p>
                ) : (
                  (() => {
                    const lanes = historyGraph ? commitGraphLanes(log.data.commits) : [];
                    const laneWidth = historyGraph
                      ? Math.max(1, ...lanes.map((row) => row.laneCount))
                      : 0;
                    return log.data.commits.map((item, index) => {
                      const row = lanes[index];
                      return (
                        <div
                          key={item.hash}
                          className="flex min-w-0 items-stretch gap-2 rounded-md px-2 py-1.5 hover:bg-accent"
                        >
                          {historyGraph ? (
                            <span
                              aria-hidden
                              data-commit-graph
                              className="relative shrink-0"
                              style={{ width: `${laneWidth * 12}px` }}
                            >
                              {row?.throughLanes.map((lane) => (
                                <span
                                  key={lane}
                                  className="absolute top-0 bottom-0 w-px bg-border"
                                  style={{ left: `${lane * 12 + 5}px` }}
                                />
                              ))}
                              {row && row.parentLane !== null ? (
                                <span
                                  className="absolute top-1/2 bottom-0 w-px bg-border"
                                  style={{ left: `${row.parentLane * 12 + 5}px` }}
                                />
                              ) : null}
                              {row?.mergeLanes.map((lane) => (
                                <span
                                  key={`merge-${lane}`}
                                  className="absolute top-1/2 bottom-0 w-px bg-border"
                                  style={{ left: `${lane * 12 + 5}px` }}
                                />
                              ))}
                              <span
                                className="absolute top-1/2 size-2 -translate-y-1/2 rounded-full bg-primary"
                                style={{ left: `${(row?.lane ?? 0) * 12 + 2}px` }}
                              />
                            </span>
                          ) : null}
                          <span className="min-w-0">
                            <span className="block truncate text-sm">{item.message}</span>
                            <span className="block text-xs text-muted-foreground">
                              <span className="font-mono">{item.shortHash}</span> · {item.author} ·{' '}
                              {new Date(item.date ?? '').toLocaleDateString(
                                getAccountLocale().locale,
                                { timeZone: getAccountLocale().timeZone },
                              )}
                              {item.parents.length > 1 ? ' · merge' : ''}
                            </span>
                          </span>
                        </div>
                      );
                    });
                  })()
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
                ? t('dataLoss.discardUntrackedBody', { path: discardTarget.path })
                : discardTarget?.kind === 'staged'
                  ? t('dataLoss.discardStagedBody', { path: discardTarget.path })
                  : t('dataLoss.discardWorktreeBody', { path: discardTarget?.path ?? '' })}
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
