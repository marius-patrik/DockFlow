import { DiffEditor } from '@monaco-editor/react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Minus } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Diff, Hunk, markEdits, parseDiff, tokenize } from 'react-diff-view';
import { useTranslation } from 'react-i18next';
import {
  ArrowDown,
  ArrowUp,
  FileText,
  GitBranch,
  GitBranch as GitBranchAnimated,
  GitCommitHorizontal,
  Plus,
  RefreshCw,
} from '@/components/AnimatedIcon';
import 'react-diff-view/style/index.css';
import { isUnauthorized, PanelEmpty, PanelError, SignInRequired } from '@/components/PanelStates';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Separator } from '@/components/ui/separator';
import { Skeleton } from '@/components/ui/skeleton';
import { Textarea } from '@/components/ui/textarea';
import { toast } from '@/components/ui/toast';
import { useSession } from '@/lib/auth-client';
import { FileTypeIcon } from '@/lib/file-icons';
import { useMonacoTheme } from '@/lib/monaco';
import { useOmnibarContribution } from '@/lib/omnibar';
import { useToolbarContributions } from '@/lib/toolbar';
import { useTRPC } from '@/lib/trpc';
import { cn } from '@/lib/utils';
import { useAppStore } from '@/store/app-store';

interface SelectedDiff {
  path: string;
  staged: boolean;
  untracked?: boolean;
}

const languageByExtension: Record<string, string> = {
  ts: 'typescript',
  tsx: 'typescript',
  js: 'javascript',
  jsx: 'javascript',
  json: 'json',
  md: 'markdown',
  css: 'css',
  html: 'html',
  rs: 'rust',
  py: 'python',
  toml: 'ini',
  yaml: 'yaml',
  yml: 'yaml',
  sql: 'sql',
  sh: 'shell',
};

function languageFor(path: string): string {
  return languageByExtension[path.split('.').pop()?.toLowerCase() ?? ''] ?? 'plaintext';
}

export function GitPanel() {
  const { t } = useTranslation();
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const { data: session } = useSession();
  const openFile = useAppStore((state) => state.openFile);
  const [selected, setSelected] = useState<SelectedDiff | null>(null);
  const [diffView, setDiffView] = useState<'side' | 'word'>('side');
  const [commitMessage, setCommitMessage] = useState('');
  const [newBranch, setNewBranch] = useState('');
  const [showNewBranch, setShowNewBranch] = useState(false);

  const enabled = Boolean(session);
  const status = useQuery({ ...trpc.git.status.queryOptions(), enabled });
  const branches = useQuery({ ...trpc.git.branches.queryOptions(), enabled });
  const log = useQuery({ ...trpc.git.log.queryOptions({ limit: 20 }), enabled });

  const invalidateGit = async () => {
    await queryClient.invalidateQueries({
      predicate: (query) => Array.isArray(query.queryKey[0]) && query.queryKey[0][0] === 'git',
    });
  };
  const onError = (error: { message: string }) =>
    toast.add({ title: 'Git operation failed', description: error.message });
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
        toast.add({ title: 'Committed' });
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
        setShowNewBranch(false);
        await invalidateGit();
      },
      onError,
    }),
  );
  const remoteAction = (label: string) => ({
    onSuccess: async (data: { output: string }) => {
      toast.add({ title: label, description: data.output.trim() || 'Done' });
      await invalidateGit();
    },
    onError,
  });
  const fetchRemote = useMutation(trpc.git.fetch.mutationOptions(remoteAction('Fetched')));
  const pull = useMutation(trpc.git.pull.mutationOptions(remoteAction('Pulled')));
  const push = useMutation(trpc.git.push.mutationOptions(remoteAction('Pushed')));
  const remoteBusy = fetchRemote.isPending || pull.isPending || push.isPending;

  const gitData = status.data;
  const branchList = branches.data?.branches.filter((item) => !item.remote) ?? [];

  // Omnibar: changed-file + branch search; selecting a file opens its diff,
  // selecting a branch checks it out.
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
      return [...files, ...branchSuggestions];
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

  useToolbarContributions('git', {
    menus: {
      panel: {
        label: 'Git',
        items: [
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
            id: 'git.branches',
            label: gitData ? `Branch: ${gitData.branch}` : 'Branches',
            icon: GitBranch,
            separatorBefore: true,
            submenu:
              branchList.length > 0
                ? branchList.map((item) => ({
                    id: `git.branch.${item.name}`,
                    label: item.name,
                    checked: item.current,
                    onSelect: () => {
                      if (!item.current) checkout.mutate({ branch: item.name });
                    },
                  }))
                : [{ id: 'git.branches.empty', label: 'No branches', disabled: true }],
          },
          {
            id: 'git.new-branch',
            label: 'New branch…',
            icon: Plus,
            disabled: !session,
            onSelect: () => setShowNewBranch(true),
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

  if (!session || isUnauthorized(status.error)) return <SignInRequired />;
  if (status.isPending) {
    return (
      <div className="grid gap-2 p-4">
        <Skeleton className="h-8 w-56" />
        <Skeleton className="h-40 w-full" />
      </div>
    );
  }
  if (status.isError) {
    return (
      <PanelEmpty
        icon={<GitBranch />}
        title="No git repository"
        description={status.error.message}
      />
    );
  }

  const { staged, unstaged, untracked } = status.data;

  const changeRow = (
    path: string,
    statusLabel: string,
    kind: 'staged' | 'unstaged' | 'untracked',
  ) => (
    <div
      key={`${kind}-${path}`}
      className={cn(
        'group flex items-center gap-1.5 rounded-md px-2 py-1 text-sm hover:bg-accent',
        selected?.path === path && selected.staged === (kind === 'staged') && 'bg-accent',
      )}
    >
      <button
        type="button"
        className="flex min-w-0 flex-1 items-center gap-1.5 text-left"
        onClick={() =>
          setSelected({ path, staged: kind === 'staged', untracked: kind === 'untracked' })
        }
        onDoubleClick={() => openFile(path)}
      >
        <FileTypeIcon name={path.split('/').pop() ?? path} />
        <span className="truncate">{path}</span>
        <Badge variant="outline" className="ml-auto shrink-0 font-mono text-[10px]">
          {statusLabel}
        </Badge>
      </button>
      {kind === 'staged' ? (
        <Button
          size="icon"
          variant="ghost"
          className="size-6 shrink-0"
          aria-label={`Unstage ${path}`}
          onClick={() => unstage.mutate({ paths: [path] })}
        >
          <Minus className="size-3.5" />
        </Button>
      ) : (
        <Button
          size="icon"
          variant="ghost"
          className="size-6 shrink-0"
          aria-label={`Stage ${path}`}
          onClick={() => stage.mutate({ paths: [path] })}
        >
          <Plus className="size-3.5" />
        </Button>
      )}
    </div>
  );

  const section = (
    title: string,
    count: number,
    action: React.ReactNode,
    children: React.ReactNode,
  ) => (
    <div className="grid gap-0.5">
      <div className="flex items-center gap-2 px-2 pt-2">
        <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
          {title} ({count})
        </p>
        <div className="ml-auto">{action}</div>
      </div>
      {count === 0 ? (
        <p className="px-2 py-1 text-xs text-muted-foreground">Nothing here.</p>
      ) : (
        children
      )}
    </div>
  );

  return (
    <div className="flex h-full flex-col bg-background">
      <div className="flex min-h-0 flex-1">
        <div className="flex w-72 shrink-0 flex-col border-r border-border">
          <ScrollArea className="min-h-0 flex-1">
            <div className="p-1.5">
              {section(
                'Staged',
                staged.length,
                staged.length > 0 ? (
                  <Button
                    size="sm"
                    variant="ghost"
                    className="h-6 px-1.5 text-xs"
                    onClick={() => unstage.mutate({ paths: staged.map((item) => item.path) })}
                  >
                    Unstage all
                  </Button>
                ) : null,
                staged.map((item) => changeRow(item.path, item.status, 'staged')),
              )}
              {section(
                'Changes',
                unstaged.length,
                unstaged.length > 0 ? (
                  <Button
                    size="sm"
                    variant="ghost"
                    className="h-6 px-1.5 text-xs"
                    onClick={() => stage.mutate({ paths: unstaged.map((item) => item.path) })}
                  >
                    Stage all
                  </Button>
                ) : null,
                unstaged.map((item) => changeRow(item.path, item.status, 'unstaged')),
              )}
              {section(
                'Untracked',
                untracked.length,
                untracked.length > 0 ? (
                  <Button
                    size="sm"
                    variant="ghost"
                    className="h-6 px-1.5 text-xs"
                    onClick={() => stage.mutate({ paths: untracked })}
                  >
                    Stage all
                  </Button>
                ) : null,
                untracked.map((path) => changeRow(path, '?', 'untracked')),
              )}

              <Separator className="my-3" />
              <div className="grid gap-2 px-2 pb-2">
                <Textarea
                  value={commitMessage}
                  onChange={(event) => setCommitMessage(event.target.value)}
                  placeholder="Commit message…"
                  rows={3}
                />
              </div>

              <Separator className="my-3" />
              <p className="px-2 text-xs font-medium uppercase tracking-wide text-muted-foreground">
                Recent commits
              </p>
              <div className="grid gap-0.5 p-1.5">
                {log.isPending ? (
                  <Skeleton className="h-16 w-full" />
                ) : log.isError ? (
                  <p className="px-2 text-xs text-destructive">{log.error.message}</p>
                ) : (
                  log.data.commits.map((item) => (
                    <div key={item.hash} className="rounded-md px-2 py-1.5 hover:bg-accent">
                      <p className="truncate text-sm">{item.message}</p>
                      <p className="text-xs text-muted-foreground">
                        <span className="font-mono">{item.shortHash}</span> · {item.author} ·{' '}
                        {new Date(item.date).toLocaleDateString()}
                      </p>
                    </div>
                  ))
                )}
              </div>
            </div>
          </ScrollArea>
        </div>

        <div className="relative flex min-w-0 flex-1 flex-col">
          <div className="absolute top-2 right-2 z-10 flex items-center gap-2">
            {selected ? (
              <Badge variant="outline" className="bg-background/80">
                {selected.path} · {selected.staged ? 'staged' : 'working tree'}
              </Badge>
            ) : null}
          </div>
          <div className="min-h-0 flex-1">
            {selected ? (
              <DiffView selected={selected} view={diffView} />
            ) : (
              <PanelEmpty
                icon={<GitCommitHorizontal />}
                title="No file selected"
                description="Pick a staged, changed or untracked file on the left."
              />
            )}
          </div>
        </div>
      </div>
      <Dialog open={showNewBranch} onOpenChange={setShowNewBranch}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>New branch</DialogTitle>
          </DialogHeader>
          <div className="grid gap-1.5">
            <Label htmlFor="git-new-branch">Branch name</Label>
            <Input
              id="git-new-branch"
              value={newBranch}
              onChange={(event) => setNewBranch(event.target.value)}
              placeholder="new-branch-name"
              autoFocus
              onKeyDown={(event) => {
                if (event.key === 'Enter' && newBranch.trim()) {
                  createBranch.mutate({ name: newBranch.trim() });
                }
              }}
            />
          </div>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setShowNewBranch(false)}>
              Cancel
            </Button>
            <Button
              disabled={!newBranch.trim() || createBranch.isPending}
              onClick={() => createBranch.mutate({ name: newBranch.trim() })}
            >
              Create &amp; checkout
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function DiffView({ selected, view }: { selected: SelectedDiff; view: 'side' | 'word' }) {
  const monacoTheme = useMonacoTheme();
  const trpc = useTRPC();
  const diff = useQuery(
    trpc.git.diff.queryOptions({ path: selected.path, staged: selected.staged }),
  );
  const original = useQuery({
    ...trpc.git.show.queryOptions({ path: selected.path, ref: 'HEAD' }),
    enabled: view === 'side',
    retry: false,
  });
  const modifiedStaged = useQuery({
    ...trpc.git.show.queryOptions({ path: selected.path, ref: 'index' }),
    enabled: view === 'side' && selected.staged,
    retry: false,
  });
  const modifiedWorking = useQuery({
    ...trpc.files.read.queryOptions({ path: selected.path }),
    enabled: view === 'side' && !selected.staged,
    retry: false,
  });

  const wordDiff = useMemo(() => {
    if (!diff.data?.diff.trim()) return null;
    try {
      const [file] = parseDiff(diff.data.diff);
      if (!file || file.hunks.length === 0) return null;
      const tokens = tokenize(file.hunks, {
        highlight: false,
        enhancers: [markEdits(file.hunks, { type: 'block' })],
      });
      return { file, tokens };
    } catch {
      return null;
    }
  }, [diff.data]);

  if (view === 'word') {
    if (diff.isPending) return <Skeleton className="m-4 h-48" />;
    if (diff.isError) return <PanelError title="Could not load diff" error={diff.error} />;
    if (!wordDiff) {
      return (
        <p className="p-4 text-sm text-muted-foreground">
          No textual diff{selected.untracked ? ' for an untracked file' : ''} — try the side-by-side
          view.
        </p>
      );
    }
    return (
      <ScrollArea className="h-full">
        <div className="p-2 text-xs">
          <Diff
            viewType="split"
            diffType={wordDiff.file.type}
            hunks={wordDiff.file.hunks}
            tokens={wordDiff.tokens}
          >
            {(hunks) => hunks.map((hunk) => <Hunk key={hunk.content} hunk={hunk} />)}
          </Diff>
        </div>
      </ScrollArea>
    );
  }

  const modified = selected.staged ? modifiedStaged : modifiedWorking;
  if (original.isPending || modified.isPending) return <Skeleton className="m-4 h-48" />;
  return (
    <DiffEditor
      original={original.data?.content ?? ''}
      modified={modified.data?.content ?? ''}
      language={languageFor(selected.path)}
      theme={monacoTheme}
      options={{
        readOnly: true,
        renderSideBySide: true,
        automaticLayout: true,
        fontSize: 13,
        scrollBeyondLastLine: false,
        minimap: { enabled: false },
      }}
    />
  );
}
