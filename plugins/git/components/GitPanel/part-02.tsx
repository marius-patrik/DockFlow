import {
  ArrowDown,
  ArrowUp,
  FileText,
  GitBranch,
  GitBranch as GitBranchAnimated,
  GitCommitHorizontal,
  Plus,
  RefreshCw,
} from '@dockflow/lib/components/AnimatedIcon';
import { Checkbox } from '@dockflow/lib/components/ui/checkbox';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import 'react-diff-view/style/index.css';
import {
  FormErrorSummary,
  focusFormField,
  RequiredMark,
} from '@dockflow/lib/components/FormErrorSummary';
import { isUnauthorized, PanelLoading, SignInRequired } from '@dockflow/lib/components/PanelStates';
import { Button } from '@dockflow/lib/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@dockflow/lib/components/ui/dialog';
import { Input } from '@dockflow/lib/components/ui/input';
import { Label } from '@dockflow/lib/components/ui/label';
import { toast } from '@dockflow/lib/components/ui/toast';
import { collectFormErrors } from '@dockflow/lib/form-errors/collect-form-errors';
import { useKeyCommand } from '@dockflow/lib/keybindings';
import { useOmnibarContribution } from '@dockflow/lib/omnibar';
import { buildSuccessToast } from '@dockflow/lib/panel-states/build-success-toast';
import { celebrateMilestone } from '@dockflow/lib/panel-states/celebrate-milestone';
import { updateSettingsValues, useSetting } from '@dockflow/lib/settings';
import { suggestBranchName } from '@dockflow/lib/smart-defaults/suggest-branch-name';
import { useToolbarContributions } from '@dockflow/lib/toolbar';
import { classifyGitConflict } from '../../functions/git/classify-git-conflict';
import { gitErrorGuidance } from '../../functions/git/git-error-guidance';
import { resolveAutofetchPeriodMs } from '../../functions/resolve-git-autofetch';
import { getGitHost } from '../git-host/get-git-host';
import {
  consumePendingGitDiff,
  GIT_DIFF_EVENT,
  type GitDiffSelection,
  SourceControl,
} from '../SourceControl';
import { RebaseDialog, StashListDialog } from './GitDialogs';
import type { SelectedDiff } from './part-01';
import { DiffView, SelectedFileBadge } from './part-03';

export function GitPanel() {
  const { t } = useTranslation();
  const host = getGitHost();
  const trpc = host.useGitApi();
  const queryClient = useQueryClient();
  const { data: session, isPending: sessionPending } = host.useSession();
  const openFile = host.openFile;
  const PanelEmpty = host.panelEmpty;
  const openPanel = host.openPanel;
  const sendItemsToComposer = host.sendItemsToComposer;
  const [selected, setSelected] = useState<SelectedDiff | null>(null);
  const [diffView, setDiffView] = useState<'side' | 'word'>('side');
  const [commitMessage, setCommitMessage] = useState('');
  const [newBranch, setNewBranch] = useState('');
  const [showNewBranch, setShowNewBranch] = useState(false);
  const [showStash, setShowStash] = useState(false);
  const [stashMessage, setStashMessage] = useState('');
  const [stashUntracked, setStashUntracked] = useState(false);
  const [showMerge, setShowMerge] = useState(false);
  const [showStashList, setShowStashList] = useState(false);
  const [showRebase, setShowRebase] = useState(false);
  const [pendingBranch, setPendingBranch] = useState<string | null>(null);
  const [branchSubmitted, setBranchSubmitted] = useState(false);
  const branchErrors = branchSubmitted
    ? collectFormErrors([
        {
          fieldId: 'git-new-branch',
          label: 'Branch name',
          message: newBranch.trim() ? null : t('formFieldRequired'),
        },
      ])
    : [];

  const enabled = Boolean(session);
  const status = useQuery({ ...trpc.git.status.queryOptions(), enabled });
  const branches = useQuery({ ...trpc.git.branches.queryOptions(), enabled });

  const invalidateGit = async () => {
    await queryClient.invalidateQueries({
      predicate: (query) => Array.isArray(query.queryKey[0]) && query.queryKey[0][0] === 'git',
    });
  };
  const onError = (error: { message: string }) =>
    toast.add({
      title: 'Git operation failed',
      description:
        classifyGitConflict(error.message) ?? gitErrorGuidance(error.message) ?? error.message,
    });
  const mutationOptions = {
    onSuccess: async () => {
      await invalidateGit();
    },
    onError,
  };

  const stage = useMutation(trpc.git.stage.mutationOptions(mutationOptions));
  const unstage = useMutation(trpc.git.unstage.mutationOptions(mutationOptions));
  const commit = useMutation(
    trpc.git.commit.mutationOptions({
      onSuccess: async () => {
        setCommitMessage('');
        setSelected(null);
        if (
          !celebrateMilestone({
            id: 'first-commit',
            title: t('panelStates.firstCommitTitle'),
            description: t('panelStates.firstCommitBody'),
          })
        ) {
          toast.add(buildSuccessToast({ title: t('panelStates.committed') }));
        }
        await invalidateGit();
      },
      onError,
    }),
  );
  const checkout = useMutation(trpc.git.checkout.mutationOptions(mutationOptions));
  const createBranch = useMutation(
    trpc.git.createBranch.mutationOptions({
      onSuccess: async () => {
        setNewBranch('');
        setBranchSubmitted(false);
        setShowNewBranch(false);
        await invalidateGit();
      },
      onError,
    }),
  );
  const deleteBranch = useMutation(
    trpc.git.deleteBranch.mutationOptions({
      onSuccess: async (data) => {
        toast.add({ title: `Deleted branch ${data.branch}` });
        await invalidateGit();
      },
      onError,
    }),
  );
  const ignoreWhitespace = useSetting<boolean>('git.diff.ignoreWhitespace') === true;
  /** Dirty-tree handling: ask carry vs stash before switching. */
  const requestCheckout = (branch: string) => {
    const data = status.data;
    const changed = data ? data.staged.length + data.unstaged.length + data.untracked.length : 0;
    if (changed > 0) setPendingBranch(branch);
    else checkout.mutate({ branch });
  };
  const submitNewBranch = () => {
    setBranchSubmitted(true);
    if (!newBranch.trim()) {
      focusFormField('git-new-branch');
      return;
    }
    createBranch.mutate({ name: newBranch.trim() });
  };
  const remoteAction = (label: string) => ({
    onSuccess: async (data: { output: string }) => {
      toast.add({ title: label, description: data.output.trim() || 'Done' });
      await invalidateGit();
    },
    onError,
  });
  const stashPush = useMutation(
    trpc.git.stashPush.mutationOptions({
      onSuccess: async (data) => {
        setShowStash(false);
        setStashMessage('');
        toast.successCopy({ done: t('panelStates.changesStashed'), detail: data.output.trim() });
        await invalidateGit();
      },
      onError,
    }),
  );
  const stashPop = useMutation(trpc.git.stashPop.mutationOptions(remoteAction('Stash pop')));
  const mergeBranch = useMutation(
    trpc.git.merge.mutationOptions({
      onSuccess: async (data) => {
        setShowMerge(false);
        toast.add({ title: `Merged ${data.branch}`, description: data.output });
        await invalidateGit();
      },
      onError,
    }),
  );
  const fetchRemote = useMutation(trpc.git.fetch.mutationOptions(remoteAction('Fetched')));
  // git.autofetch: silent fetch on mount + interval while this panel
  // is mounted; errors stay silent so an offline remote cannot spam
  // toasts. Period is in seconds (VS Code semantics).
  const autofetch = useSetting<boolean>('git.autofetch') === true;
  const autofetchPeriodMs = resolveAutofetchPeriodMs(useSetting<unknown>('git.autofetchPeriod'));
  const silentFetch = useMutation(
    trpc.git.fetch.mutationOptions({
      onSuccess: async () => {
        await invalidateGit();
      },
      onError: () => undefined,
    }),
  );
  const silentFetchRef = useRef(silentFetch.mutate);
  silentFetchRef.current = silentFetch.mutate;
  useEffect(() => {
    if (!autofetch || !enabled) return;
    silentFetchRef.current();
    const timer = setInterval(() => silentFetchRef.current(), autofetchPeriodMs);
    return () => clearInterval(timer);
  }, [autofetch, autofetchPeriodMs, enabled]);
  const pull = useMutation(trpc.git.pull.mutationOptions(remoteAction('Pulled')));
  const push = useMutation(trpc.git.push.mutationOptions(remoteAction('Pushed')));
  const remoteBusy = fetchRemote.isPending || pull.isPending || push.isPending;

  // Sidebar Source Control clicks park a diff selection + open this
  // panel; consume it on mount and on later broadcasts.
  useEffect(() => {
    const pending = consumePendingGitDiff();
    if (pending) setSelected(pending);
    const onDiff = (event: Event) => {
      const detail = (event as CustomEvent<GitDiffSelection>).detail;
      if (detail) {
        consumePendingGitDiff();
        setSelected(detail);
      }
    };
    window.addEventListener(GIT_DIFF_EVENT, onDiff);
    return () => window.removeEventListener(GIT_DIFF_EVENT, onDiff);
  }, []);

  const gitData = status.data;
  const branchList =
    branches.data?.branches.filter(
      (item): item is typeof item & { name: string } => !item.remote && Boolean(item.name),
    ) ?? [];

  // Smart default (UX phase 33): prefill from the draft commit
  // message, changed paths and the repo's branch prefix style.
  const openNewBranch = () => {
    setNewBranch(
      suggestBranchName({
        commitMessage,
        changedPaths: [
          ...(gitData?.staged ?? []).map((item) => item.path),
          ...(gitData?.unstaged ?? []).map((item) => item.path),
          ...(gitData?.untracked ?? []),
        ],
        existingBranches: branchList.map((item) => item.name),
      }),
    );
    setShowNewBranch(true);
  };

  // Omnibar: changed-file + branch search; selecting a file opens its diff,
  // selecting a branch checks it out.
  const client = trpc;
  const sendDiffTo = async (destination: 'assistant' | 'agent') => {
    const captured = await client.context.capture({ kind: 'diff', staged: true });
    sendItemsToComposer(captured.items, {
      destination: { kind: destination },
      message: 'Review the staged diff.',
    });
  };
  useOmnibarContribution('git', {
    placeholder: t('omnibar.gitPlaceholder', {
      defaultValue: 'Search changed files and branches…',
    }),
    modeLabel: t('git'),
    icon: GitBranchAnimated,
    disabled: !session,
    emptySuggestionsLabel: t('omnibar.noSuggestions', { defaultValue: 'No matches' }),
    suggestions: (query) => {
      const needle = query.trim().toLowerCase();
      const matches = (text: string) => !needle || text.toLowerCase().includes(needle);
      const files = [
        ...(gitData?.staged ?? []).map((item) => ({
          path: item.path,
          staged: true,
          untracked: false,
          status: item.status,
        })),
        ...(gitData?.unstaged ?? []).map((item) => ({
          path: item.path,
          staged: false,
          untracked: false,
          status: item.status,
        })),
        ...(gitData?.untracked ?? []).map((path) => ({
          path,
          staged: false,
          untracked: true,
          status: 'untracked',
        })),
      ]
        .filter((item) => matches(item.path))
        .slice(0, 10)
        .map((item) => ({
          id: `git-file:${item.staged ? 'staged' : 'worktree'}:${item.path}`,
          label: item.path,
          description: item.untracked
            ? 'untracked'
            : `${item.staged ? 'staged' : 'unstaged'} · ${item.status}`,
          icon: FileText,
          group: 'Changed files',
          onSelect: () =>
            setSelected({ path: item.path, staged: item.staged, untracked: item.untracked }),
        }));
      const branchSuggestions = branchList
        .filter((item) => matches(item.name))
        .slice(0, 6)
        .map((item) => ({
          id: `git-branch:${item.name}`,
          label: item.name,
          description: item.current ? 'current branch' : 'check out',
          icon: GitBranchAnimated,
          group: 'Branches',
          disabled: item.current,
          onSelect: () => checkout.mutate({ branch: item.name }),
        }));
      const actions = [
        {
          id: 'git-action:create-pr',
          label: 'Create pull request…',
          description: gitData ? `from ${gitData.branch}` : undefined,
          icon: GitBranchAnimated,
          group: 'Actions',
          onSelect: () => window.dispatchEvent(new CustomEvent('dockflow:create-pr')),
        },
        {
          id: 'git-action:send-diff-assistant',
          label: 'Send staged diff to Assistant',
          icon: GitBranchAnimated,
          group: 'Actions',
          onSelect: () => void sendDiffTo('assistant'),
        },
        {
          id: 'git-action:send-diff-agent',
          label: 'Send staged diff to Agent',
          icon: GitBranchAnimated,
          group: 'Actions',
          onSelect: () => void sendDiffTo('agent'),
        },
      ].filter((item) => matches(item.label));
      return [...actions, ...files, ...branchSuggestions];
    },
    onSubmit: (value) => {
      const needle = value.trim().toLowerCase();
      if (!needle) return;
      const file =
        gitData?.staged.find((item) => item.path.toLowerCase().includes(needle)) ??
        gitData?.unstaged.find((item) => item.path.toLowerCase().includes(needle));
      if (file) {
        setSelected({ path: file.path, staged: gitData?.staged.includes(file) ?? false });
        return;
      }
      const untracked = gitData?.untracked.find((path) => path.toLowerCase().includes(needle));
      if (untracked) setSelected({ path: untracked, staged: false, untracked: true });
    },
  });

  useKeyCommand({
    id: 'git.create-pull-request',
    label: 'Create pull request',
    category: 'Source Control',
    defaultBinding: 'mod+shift+p',
    handler: () => window.dispatchEvent(new CustomEvent('dockflow:create-pr')),
  });
  useKeyCommand({
    id: 'git.send-staged-diff-assistant',
    label: 'Send staged diff to Assistant',
    category: 'Source Control',
    defaultBinding: '',
    handler: () => void sendDiffTo('assistant'),
  });

  useToolbarContributions('git', {
    menus: {
      panel: {
        label: 'Source Control',
        items: [
          {
            id: 'git.fetch',
            label: fetchRemote.isPending ? 'Fetching…' : 'Fetch',
            icon: RefreshCw,
            disabled: !session || remoteBusy,
            onSelect: () => fetchRemote.mutate(),
          },
          {
            id: 'git.pull',
            label: pull.isPending ? 'Pulling…' : 'Pull',
            icon: ArrowDown,
            disabled: !session || remoteBusy,
            onSelect: () => pull.mutate(),
          },
          {
            id: 'git.push',
            label: push.isPending ? 'Pushing…' : 'Push',
            icon: ArrowUp,
            disabled: !session || remoteBusy,
            onSelect: () => push.mutate(),
          },
          {
            id: 'git.branches',
            label: gitData ? `Branch: ${gitData.branch}` : 'Branches',
            icon: GitBranch,
            separatorBefore: true,
            submenu:
              branchList.length > 0
                ? [
                    ...branchList.map((item) => ({
                      id: `git.branch.${item.name}`,
                      label: item.name,
                      checked: item.current,
                      onSelect: () => {
                        if (!item.current) requestCheckout(item.name);
                      },
                    })),
                    ...branchList
                      .filter((item) => !item.current)
                      .map((item) => ({
                        id: `git.branch.delete.${item.name}`,
                        label: `Delete branch ${item.name}`,
                        destructive: true,
                        separatorBefore: item === branchList.find((b) => !b.current),
                        onSelect: () => deleteBranch.mutate({ branch: item.name }),
                      })),
                  ]
                : [{ id: 'git.branches.empty', label: 'No branches', disabled: true }],
          },
          {
            id: 'git.create-pr',
            label: 'Create pull request…',
            icon: GitBranch,
            disabled: !session,
            onSelect: () => window.dispatchEvent(new CustomEvent('dockflow:create-pr')),
          },
          {
            id: 'git.new-branch',
            label: 'New branch…',
            icon: Plus,
            disabled: !session,
            onSelect: openNewBranch,
          },
          {
            id: 'git.stash',
            label: t('contextBus.stashChanges', { defaultValue: 'Stash changes…' }),
            icon: GitBranch,
            separatorBefore: true,
            disabled: !session,
            onSelect: () => setShowStash(true),
          },
          {
            id: 'git.stash-pop',
            label: t('contextBus.stashPop', { defaultValue: 'Stash pop (latest)' }),
            icon: GitBranch,
            disabled: !session || stashPop.isPending,
            onSelect: () => stashPop.mutate(undefined),
          },
          {
            id: 'git.merge',
            label: t('contextBus.mergeBranch', { defaultValue: 'Merge branch…' }),
            icon: GitBranch,
            disabled: !session,
            onSelect: () => setShowMerge(true),
          },
          {
            id: 'git.stash-list',
            label: 'Stashes…',
            icon: GitBranch,
            disabled: !session,
            onSelect: () => setShowStashList(true),
          },
          {
            id: 'git.rebase',
            label: 'Interactive rebase…',
            icon: GitBranch,
            disabled: !session,
            onSelect: () => setShowRebase(true),
          },
          {
            id: 'git.diff-ignore-whitespace',
            label: 'Ignore whitespace in diffs',
            checked: ignoreWhitespace,
            onSelect: () =>
              updateSettingsValues({ 'git.diff.ignoreWhitespace': !ignoreWhitespace }),
          },
          {
            id: 'git.stage-all',
            label: 'Stage all changes',
            separatorBefore: true,
            disabled: !gitData || gitData.unstaged.length + gitData.untracked.length === 0,
            onSelect: () =>
              gitData &&
              stage.mutate({
                paths: [...gitData.unstaged.map((item) => item.path), ...gitData.untracked],
              }),
          },
          {
            id: 'git.unstage-all',
            label: 'Unstage all',
            disabled: !gitData || gitData.staged.length === 0,
            onSelect: () =>
              gitData && unstage.mutate({ paths: gitData.staged.map((item) => item.path) }),
          },
          {
            id: 'git.commit',
            label: gitData ? `Commit ${gitData.staged.length} file(s)` : 'Commit',
            icon: GitCommitHorizontal,
            disabled:
              !commitMessage.trim() || !gitData || gitData.staged.length === 0 || commit.isPending,
            onSelect: () => commit.mutate({ message: commitMessage.trim() }),
          },
          {
            id: 'git.diff-view',
            label: 'Diff view',
            separatorBefore: true,
            submenu: [
              {
                id: 'git.diff.side',
                label: 'Side by side',
                checked: diffView === 'side',
                onSelect: () => setDiffView('side'),
              },
              {
                id: 'git.diff.word',
                label: 'Word diff',
                checked: diffView === 'word',
                onSelect: () => setDiffView('word'),
              },
            ],
          },
          {
            id: 'git.open-selected',
            label: 'Open selected file',
            disabled: !selected,
            onSelect: () => selected && openFile(selected.path),
          },
        ],
      },
    },
    context: [
      {
        id: 'git.stash',
        label: t('contextBus.stashChanges', { defaultValue: 'Stash changes…' }),
        disabled: !session,
        onSelect: () => setShowStash(true),
      },
      {
        id: 'git.stash-pop',
        label: t('contextBus.stashPop', { defaultValue: 'Stash pop (latest)' }),
        disabled: !session || stashPop.isPending,
        onSelect: () => stashPop.mutate(undefined),
      },
      {
        id: 'git.merge',
        label: t('contextBus.mergeBranch', { defaultValue: 'Merge branch…' }),
        disabled: !session,
        onSelect: () => setShowMerge(true),
      },
      {
        id: 'git.fetch',
        label: 'Fetch',
        icon: RefreshCw,
        disabled: !session || remoteBusy,
        onSelect: () => fetchRemote.mutate(),
      },
      {
        id: 'git.pull',
        label: 'Pull',
        icon: ArrowDown,
        disabled: !session || remoteBusy,
        onSelect: () => pull.mutate(),
      },
      {
        id: 'git.push',
        label: 'Push',
        icon: ArrowUp,
        disabled: !session || remoteBusy,
        onSelect: () => push.mutate(),
      },
      {
        id: 'git.commit',
        label: 'Commit staged changes',
        icon: GitCommitHorizontal,
        disabled:
          !commitMessage.trim() || !gitData || gitData.staged.length === 0 || commit.isPending,
        onSelect: () => commit.mutate({ message: commitMessage.trim() }),
      },
    ],
    actions: [
      {
        id: 'git.refresh',
        label: 'Refresh status',
        icon: RefreshCw,
        disabled: !session,
        onSelect: () => void invalidateGit(),
      },
      {
        id: 'git.fetch',
        label: 'Fetch',
        icon: RefreshCw,
        disabled: !session || remoteBusy,
        onSelect: () => fetchRemote.mutate(),
      },
      {
        id: 'git.pull',
        label: 'Pull',
        icon: ArrowDown,
        disabled: !session || remoteBusy,
        onSelect: () => pull.mutate(),
      },
      {
        id: 'git.push',
        label: 'Push',
        icon: ArrowUp,
        disabled: !session || remoteBusy,
        onSelect: () => push.mutate(),
      },
      {
        id: 'git.commit',
        label: 'Commit staged changes',
        icon: GitCommitHorizontal,
        disabled:
          !commitMessage.trim() || !gitData || gitData.staged.length === 0 || commit.isPending,
        onSelect: () => commit.mutate({ message: commitMessage.trim() }),
      },
    ],
    status: gitData
      ? [
          {
            id: 'git.branch',
            label: `${gitData.branch}${gitData.ahead ? ` ↑${gitData.ahead}` : ''}${gitData.behind ? ` ↓${gitData.behind}` : ''}`,
            icon: GitBranch,
          },
        ]
      : [],
  });

  if (sessionPending)
    return <PanelLoading label="Loading source control…" stage="Checking session…" />;
  if (!session) return <SignInRequired />;
  if (isUnauthorized(status.error))
    return (
      <PanelEmpty
        kind="offline"
        title="Session rejected by server"
        description="You are signed in, but this server rejected the session for Source Control. Reconnect this server, then retry."
      >
        <Button size="sm" onClick={() => void status.refetch()}>
          Retry
        </Button>
      </PanelEmpty>
    );
  if (status.isPending)
    return (
      <PanelLoading
        label="Loading source control…"
        stage="Reading repository status…"
        onCancel={() => void queryClient.cancelQueries({ queryKey: trpc.git.status.queryKey() })}
      />
    );
  if (status.isError || (status.data && !status.data.isRepo)) {
    return (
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

  return (
    <div className="flex h-full flex-col bg-background">
      <div className="flex min-h-0 flex-1">
        {/* Unified Source Control (comfortable density); the sidebar
            view is the same component compact. Toolbar/omnibar/diff
            stay with this wrapper. */}
        {/* min-h-0 so the column cannot exceed the panel height and
            clip SourceControl's last row at the bottom edge. */}
        <div className="flex min-h-0 w-72 shrink-0 flex-col border-e border-border">
          <SourceControl
            density="comfortable"
            selected={selected}
            onSelect={setSelected}
            commitMessage={commitMessage}
            onCommitMessageChange={setCommitMessage}
            onCommitted={() => setSelected(null)}
          />
        </div>

        <div className="relative flex min-w-0 flex-1 flex-col">
          <div className="absolute top-2 end-2 z-10 flex items-center gap-2">
            {selected ? <SelectedFileBadge selected={selected} /> : null}
          </div>
          <div className="min-h-0 flex-1">
            {selected ? (
              <DiffView
                selected={selected}
                view={diffView}
                onSwitchToSide={() => setDiffView('side')}
              />
            ) : (
              <PanelEmpty
                kind="no-results"
                title="No file selected"
                description="Pick a staged, changed or untracked file on the left."
              >
                <Button size="sm" onClick={() => void status.refetch()}>
                  Refresh changes
                </Button>
              </PanelEmpty>
            )}
          </div>
        </div>
      </div>
      <Dialog
        open={showNewBranch}
        onOpenChange={(open) => {
          setShowNewBranch(open);
          if (!open) setBranchSubmitted(false);
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>New branch</DialogTitle>
          </DialogHeader>
          <div className="grid gap-1.5">
            <FormErrorSummary errors={branchErrors} />
            <Label htmlFor="git-new-branch">
              Branch name
              <RequiredMark />
            </Label>
            <Input
              id="git-new-branch"
              value={newBranch}
              onChange={(event) => setNewBranch(event.target.value)}
              onFocus={(event) => event.target.select()}
              placeholder="new-branch-name"
              autoFocus
              aria-required
              aria-invalid={branchErrors.length > 0 || undefined}
              aria-describedby={branchErrors.length > 0 ? 'git-new-branch-error' : undefined}
              onKeyDown={(event) => {
                if (event.key === 'Enter') submitNewBranch();
              }}
            />
            {branchErrors[0] ? (
              <p id="git-new-branch-error" className="text-xs text-destructive">
                {branchErrors[0].message}
              </p>
            ) : null}
            <p className="text-xs text-muted-foreground">{t('smartDefaultHint')}</p>
          </div>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setShowNewBranch(false)}>
              Cancel
            </Button>
            <Button disabled={createBranch.isPending} onClick={submitNewBranch}>
              Create &amp; checkout
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <Dialog open={showStash} onOpenChange={setShowStash}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {t('contextBus.stashChanges', { defaultValue: 'Stash changes…' })}
            </DialogTitle>
          </DialogHeader>
          <div className="grid gap-1.5">
            <Label htmlFor="git-stash-message">
              {t('contextBus.stashMessage', { defaultValue: 'Stash message (optional)' })}
            </Label>
            <Input
              id="git-stash-message"
              value={stashMessage}
              onChange={(event) => setStashMessage(event.target.value)}
              autoFocus
              onKeyDown={(event) => {
                if (event.key === 'Enter') {
                  stashPush.mutate({
                    message: stashMessage.trim() || undefined,
                    includeUntracked: stashUntracked,
                  });
                }
              }}
            />
            <label className="flex items-center gap-2 text-sm">
              <Checkbox
                checked={stashUntracked}
                onCheckedChange={(event) => setStashUntracked(event)}
              />
              {t('contextBus.stashIncludeUntracked', {
                defaultValue: 'Include untracked files',
              })}
            </label>
          </div>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setShowStash(false)}>
              {t('contextBus.cancel', { defaultValue: 'Cancel' })}
            </Button>
            <Button
              disabled={stashPush.isPending}
              onClick={() =>
                stashPush.mutate({
                  message: stashMessage.trim() || undefined,
                  includeUntracked: stashUntracked,
                })
              }
            >
              {t('contextBus.stash', { defaultValue: 'Stash' })}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <Dialog open={showMerge} onOpenChange={setShowMerge}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {t('contextBus.mergeIntoCurrent', {
                branch: gitData?.branch ?? '',
                defaultValue: 'Merge into {{branch}}',
              })}
            </DialogTitle>
          </DialogHeader>
          <div className="grid gap-1">
            {branchList
              .filter((item) => !item.current)
              .map((item) => (
                <Button
                  key={item.name}
                  variant="ghost"
                  className="justify-start"
                  disabled={mergeBranch.isPending}
                  onClick={() => mergeBranch.mutate({ branch: item.name })}
                >
                  <GitBranch className="size-4" /> {item.name}
                </Button>
              ))}
          </div>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setShowMerge(false)}>
              {t('contextBus.cancel', { defaultValue: 'Cancel' })}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <StashListDialog open={showStashList} onOpenChange={setShowStashList} />
      <RebaseDialog open={showRebase} onOpenChange={setShowRebase} />
      <Dialog
        open={pendingBranch !== null}
        onOpenChange={(open) => !open && setPendingBranch(null)}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Switch to {pendingBranch} with uncommitted changes?</DialogTitle>
          </DialogHeader>
          <p className="text-sm text-muted-foreground">
            Carry the changes with you (git refuses if they conflict with the other branch), or
            stash them here and switch clean. Stashed work waits in Stashes… to pop later.
          </p>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setPendingBranch(null)}>
              Cancel
            </Button>
            <Button
              variant="outline"
              disabled={stashPush.isPending || checkout.isPending}
              onClick={async () => {
                const branch = pendingBranch;
                setPendingBranch(null);
                if (!branch) return;
                await stashPush.mutateAsync({ includeUntracked: true });
                checkout.mutate({ branch });
              }}
            >
              Stash and switch
            </Button>
            <Button
              disabled={checkout.isPending}
              onClick={() => {
                const branch = pendingBranch;
                setPendingBranch(null);
                if (branch) checkout.mutate({ branch });
              }}
            >
              Carry changes and switch
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
