import { formatCount } from '@dockflow/lib/number-format/format-count';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Star } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Check, ChevronsUpDown, Clock, Download, Github, Lock } from '@/components/AnimatedIcon';
import { LongWorkStatus } from '@/components/panel-states/LongWorkStatus';
import { RepoIcon } from '@/components/RepoIcon';
import { Tip } from '@/components/Tip';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from '@/components/ui/command';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { toast } from '@/components/ui/toast';
import i18n from '@/i18n';
import { useSession } from '@/lib/auth-client';
import { fireAndForget } from '@/lib/caught-error/fire-and-forget';
import { openPanel } from '@/lib/layout';
import type { ShellRegionId } from '@/lib/shell-layout';
import { useTRPC } from '@/lib/trpc';
import { type ActiveRepo, useAppStore } from '@/store/app-store';

interface GithubRepoRow {
  fullName: string;
  private: boolean;
  description: string | null;
  language: string | null;
  stars: number;
  cloned: boolean;
}

/**
 * Repo selector (shell element `repo-selector`, status bar by default):
 * dropdown over workspace folders + clones, ALL of the user's GitHub
 * repos, and public GitHub search. Switching sets the active repo
 * context Files / Git / GitHub / new terminals follow
 * (.agents/notes/requirements/repo-selector.md). Uncloned GitHub repos offer clone &
 * open, or open in the GitHub tab — in-app, never an external site.
 */
export function RepoSelector({ region }: { region: ShellRegionId }) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const { data: session } = useSession();
  const activeRepo = useAppStore((state) => state.activeRepo);
  const setActiveRepo = useAppStore((state) => state.setActiveRepo);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [debounced, setDebounced] = useState('');
  const [pendingGithub, setPendingGithub] = useState<GithubRepoRow | null>(null);

  // file.open-folder (VS Code Open Folder): open the workspace picker.
  useEffect(() => {
    const onOpenFolder = () => setOpen(true);
    window.addEventListener('dockflow:open-folder', onOpenFolder);
    return () => window.removeEventListener('dockflow:open-folder', onOpenFolder);
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => setDebounced(query.trim()), 300);
    return () => clearTimeout(timer);
  }, [query]);

  const signedIn = Boolean(session);
  const active = useQuery({
    ...trpc.repos.active.queryOptions(),
    enabled: signedIn,
  });
  // Server record is authoritative; reconcile the local mirror.
  useEffect(() => {
    if (active.data && active.data.active.id !== useAppStore.getState().activeRepo.id) {
      setActiveRepo(active.data.active);
    }
  }, [active.data, setActiveRepo]);

  const local = useQuery({
    ...trpc.repos.local.queryOptions(),
    enabled: open && signedIn,
  });
  const mine = useQuery({
    ...trpc.repos.mine.queryOptions(),
    enabled: open && signedIn,
    retry: false,
  });
  const search = useQuery({
    ...trpc.repos.search.queryOptions({ query: debounced }),
    enabled: open && signedIn && debounced.length >= 2,
    retry: false,
  });

  const applyActive = (repo: ActiveRepo) => {
    setActiveRepo(repo);
    fireAndForget(
      'invalidate repos queries',
      queryClient.invalidateQueries(trpc.repos.pathFilter()),
    );
    fireAndForget(
      'invalidate files queries',
      queryClient.invalidateQueries(trpc.files.pathFilter()),
    );
    fireAndForget('invalidate git queries', queryClient.invalidateQueries(trpc.git.pathFilter()));
    toast.add({
      title: `Active repo: ${repo.fullName ?? repo.label}`,
      description: 'Files, Source Control and new terminals now use this repo.',
    });
  };

  const setActive = useMutation(
    trpc.repos.setActive.mutationOptions({
      onSuccess: (record) => applyActive(record.active),
      onError: (error) => toast.add({ title: 'Could not switch repo', description: error.message }),
    }),
  );
  const clone = useMutation(
    trpc.repos.clone.mutationOptions({
      onSuccess: (record) => {
        applyActive(record.active);
        setPendingGithub(null);
        setOpen(false);
        openPanel('files');
      },
      onError: (error) => toast.add({ title: 'Clone failed', description: error.message }),
    }),
  );

  const needle = debounced.toLowerCase();
  const matches = (text: string) => !needle || text.toLowerCase().includes(needle);
  const recent = (active.data?.recent ?? []).filter(
    (repo) => repo.id !== activeRepo.id && matches(repo.fullName ?? repo.label),
  );
  const localRepos = (local.data?.repos ?? []).filter((repo) =>
    matches(repo.fullName ?? repo.label),
  );
  const localFullNames = useMemo(
    () =>
      new Set(
        (local.data?.repos ?? [])
          .map((repo) => repo.fullName?.toLowerCase())
          .filter((fullName): fullName is string => Boolean(fullName)),
      ),
    [local.data],
  );
  const myRepos = (mine.data?.repos ?? []).filter((repo) => matches(repo.fullName));
  const publicRepos = (search.data?.repos ?? []).filter(
    (repo) => !myRepos.some((mineRepo) => mineRepo.fullName === repo.fullName),
  );

  const chooseLocal = (id: string) => {
    setOpen(false);
    setQuery('');
    if (id !== activeRepo.id) setActive.mutate({ id });
  };
  const chooseGithub = (repo: GithubRepoRow) => {
    const localMatch = (local.data?.repos ?? []).find(
      (entry) => entry.fullName?.toLowerCase() === repo.fullName.toLowerCase(),
    );
    if (localMatch) {
      chooseLocal(localMatch.id);
    } else {
      setPendingGithub(repo);
    }
  };
  const requestGithubRepo = useAppStore((state) => state.requestGithubRepo);
  const openInGithubTab = (repo: GithubRepoRow) => {
    requestGithubRepo(repo.fullName);
    setPendingGithub(null);
    setOpen(false);
    setQuery('');
    openPanel('github');
  };

  const githubRow = (repo: GithubRepoRow, group: string) => (
    <CommandItem
      key={`${group}:${repo.fullName}`}
      value={`${group} ${repo.fullName}`}
      onSelect={() => chooseGithub(repo)}
    >
      <Github className="size-(--icon-size) shrink-0" />
      <span className="min-w-0 flex-1 truncate">{repo.fullName}</span>
      {repo.private ? (
        <Lock className="size-(--icon-size-sm) shrink-0 text-muted-foreground" />
      ) : null}
      {repo.language ? (
        <span className="shrink-0 text-xs text-muted-foreground">{repo.language}</span>
      ) : null}
      {repo.stars > 0 ? (
        <span className="flex shrink-0 items-center gap-0.5 text-xs text-muted-foreground">
          <Star className="size-(--icon-size-sm)" />
          {formatCount(repo.stars, i18n.language)}
        </span>
      ) : null}
      {repo.cloned || localFullNames.has(repo.fullName.toLowerCase()) ? (
        <Badge variant="secondary">cloned</Badge>
      ) : null}
      {activeRepo.fullName === repo.fullName ? (
        <Check className="size-(--icon-size) shrink-0" />
      ) : null}
    </CommandItem>
  );

  const trigger = (
    <Button
      variant="ghost"
      size="sm"
      className={
        region === 'sidebar'
          ? 'h-7 w-full justify-start gap-1.5 px-1.5 font-normal'
          : 'h-7 max-w-56 gap-1.5 px-2 font-normal'
      }
      aria-label={`Active repo: ${activeRepo.fullName ?? activeRepo.label}. Select repository`}
    >
      <RepoIcon />
      <span className="min-w-0 truncate">{activeRepo.fullName ?? activeRepo.label}</span>
      <ChevronsUpDown className="size-(--icon-size-sm) shrink-0 text-muted-foreground" />
    </Button>
  );

  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (!next) {
          setQuery('');
          setPendingGithub(null);
        }
      }}
    >
      <Tip content="Select repository">
        <PopoverTrigger render={trigger} />
      </Tip>
      <PopoverContent className="w-96 p-0" align="start">
        {pendingGithub ? (
          <div className="grid gap-3 p-4">
            <div className="grid gap-1">
              <div className="flex items-center gap-2 font-medium">
                <Github className="size-(--icon-size)" />
                {pendingGithub.fullName}
                {pendingGithub.private ? (
                  <Lock className="size-(--icon-size-sm) text-muted-foreground" />
                ) : null}
              </div>
              {pendingGithub.description ? (
                <p className="text-sm text-muted-foreground">{pendingGithub.description}</p>
              ) : null}
              <p className="text-xs text-muted-foreground">
                Not cloned yet. Clone it into the workspace, or open it in the GitHub tab.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button
                size="sm"
                disabled={clone.isPending}
                onClick={() => {
                  const [owner, repo] = pendingGithub.fullName.split('/');
                  if (owner && repo) clone.mutate({ owner, repo });
                }}
              >
                <Download className="size-(--icon-size)" />
                {clone.isPending ? 'Cloning…' : 'Clone & open'}
              </Button>
              <Button size="sm" variant="secondary" onClick={() => openInGithubTab(pendingGithub)}>
                Open in GitHub tab
              </Button>
              <Button size="sm" variant="ghost" onClick={() => setPendingGithub(null)}>
                Back
              </Button>
            </div>
            {clone.isPending ? (
              <LongWorkStatus stage={`Cloning ${pendingGithub.fullName}…`} />
            ) : null}
          </div>
        ) : (
          <Command shouldFilter={false}>
            <CommandInput
              placeholder="Search your repos and all of GitHub…"
              value={query}
              onValueChange={setQuery}
            />
            <CommandList className="max-h-[28rem]">
              <CommandEmpty>
                {signedIn ? 'No repositories found.' : 'Sign in to select a repository.'}
              </CommandEmpty>
              {recent.length > 0 ? (
                <CommandGroup heading="Recent">
                  {recent.map((repo) => (
                    <CommandItem
                      key={`recent:${repo.id}`}
                      value={`recent ${repo.id}`}
                      onSelect={() => chooseLocal(repo.id)}
                    >
                      <Clock className="size-(--icon-size) shrink-0" />
                      <span className="min-w-0 flex-1 truncate">{repo.fullName ?? repo.label}</span>
                    </CommandItem>
                  ))}
                </CommandGroup>
              ) : null}
              {localRepos.length > 0 ? (
                <CommandGroup heading="Workspace">
                  {localRepos.map((repo) => (
                    <CommandItem
                      key={repo.id}
                      value={`local ${repo.id}`}
                      onSelect={() => chooseLocal(repo.id)}
                    >
                      <RepoIcon />
                      <span className="min-w-0 flex-1 truncate">{repo.fullName ?? repo.label}</span>
                      <span className="shrink-0 text-xs text-muted-foreground">
                        {repo.kind === 'clone' ? 'clone' : repo.isGit ? 'git' : 'folder'}
                      </span>
                      {activeRepo.id === repo.id ? (
                        <Check className="size-(--icon-size) shrink-0" />
                      ) : null}
                    </CommandItem>
                  ))}
                </CommandGroup>
              ) : null}
              {mine.isError || mine.data?.connected === false ? (
                <CommandGroup heading="My GitHub repos">
                  <CommandItem disabled value="mine-error">
                    <Github className="size-(--icon-size) shrink-0" />
                    <span className="truncate text-muted-foreground">
                      {mine.isError
                        ? 'GitHub repos could not be loaded.'
                        : 'GitHub not connected — connect from the account menu.'}
                    </span>
                  </CommandItem>
                </CommandGroup>
              ) : myRepos.length > 0 ? (
                <CommandGroup
                  heading={`My GitHub repos${mine.data ? ` (${mine.data.total})` : ''}`}
                >
                  {myRepos.map((repo) => githubRow(repo, 'mine'))}
                </CommandGroup>
              ) : null}
              {debounced.length >= 2 ? (
                <CommandGroup
                  heading={`Public GitHub${search.data ? ` (${formatCount(search.data.total, i18n.language)})` : ''}`}
                >
                  {search.isLoading ? (
                    <CommandItem disabled value="search-loading">
                      Searching GitHub…
                    </CommandItem>
                  ) : publicRepos.length > 0 ? (
                    publicRepos.map((repo) => githubRow(repo, 'public'))
                  ) : (
                    <CommandItem disabled value="search-empty">
                      No public repositories match.
                    </CommandItem>
                  )}
                </CommandGroup>
              ) : null}
            </CommandList>
          </Command>
        )}
      </PopoverContent>
    </Popover>
  );
}
