import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { cn } from 'cn';
import {
  ArrowLeft,
  ArrowRight,
  Bell,
  Building2,
  CircleDot,
  Code2,
  Compass,
  Download,
  ExternalLink,
  GitPullRequest,
  Home,
  KanbanSquare,
  RefreshCw,
  Search,
  Settings,
  Unplug,
  UserRound,
} from 'lucide-react';
import {
  type ClipboardEvent,
  type MouseEvent,
  useCallback,
  useEffect,
  useRef,
  useState,
} from 'react';
import { useTranslation } from 'react-i18next';
import { Copy, Github } from '@/components/AnimatedIcon';
import { GitHubConnectDialog } from '@/components/GitHubConnectDialog';
import { isUnauthorized, PanelEmpty, SignInRequired } from '@/components/PanelStates';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { toast } from '@/components/ui/toast';
import type { DensityVariant } from '@/components/WorkspaceSearch';
import { useSession } from '@/lib/auth-client';
import { siGithub } from '@/lib/brand-icons';
import { openBrowserTab } from '@/lib/browser-engine';
import { writeClipboardText } from '@/lib/clipboard';
import { useContextActions } from '@/lib/context-target';
import { BrandIcon } from '@/lib/file-icons';
import {
  type GitHubRepoTab,
  type GitHubRoute,
  gitHubRouteUrl,
  parseGitHubUrl,
} from '@/lib/github-route';
import {
  canMoveRouteHistory,
  extractGitHubRouteFromText,
  type GitHubRouteHistory,
  initialRouteHistory,
  moveRouteHistory,
  parsePersistedRoute,
  persistedRouteKey,
  pushRouteHistory,
  routeLabel,
  routeRepo,
} from '@/lib/github-shell';
import { useKeyCommand } from '@/lib/keybindings';
import { openPanel } from '@/lib/layout';
import { useToolbarContributions } from '@/lib/toolbar';
import { useTRPC } from '@/lib/trpc';
import { useAppStore } from '@/store/app-store';
import { AccountSettings } from './github/account';
import { FileDetail } from './github/code';
import { DiscussionDetail } from './github/discussions';
import { ExploreView } from './github/explore';
import { GistDetail, GistList } from './github/gists';
import { OrgDetail, OrgList } from './github/orgs';
import { ProjectDetail, ProjectList } from './github/projects';
import { RepoDetail } from './github/repo-detail';
import { RepoList } from './github/repo-list';
import { GlobalSearch, Notifications } from './github/search-notifications';
import { ProfileView } from './github/social';
import { IssueDetail, PullDetail } from './github/thread-detail';

export type GitHubTab = GitHubRepoTab;

/**
 * Unified GitHub client: ONE component behind the GitHub tab
 * (density="comfortable": repository column + detail) and the sidebar
 * GitHub view (density="compact": stacked). Everything opens in-app —
 * repositories, files, issues, PRs, actions, releases, notifications.
 * The external website is reachable only through the explicit
 * "Open in browser tab" context action, which targets Dockflow's own
 * Browser tab (contract: docs/plans/github-client.md).
 */
export function GitHubBrowser({
  density = 'comfortable',
  selectedRepo,
  onSelectRepo,
  tab,
  onTabChange,
  onOpenPanel,
}: {
  density?: DensityVariant | undefined;
  selectedRepo: string | null;
  onSelectRepo: (repo: string | null) => void;
  tab: GitHubTab;
  onTabChange: (tab: GitHubTab) => void;
  /** Compact only: "open in GitHub tab" affordance. */
  onOpenPanel?: () => void;
}) {
  const { t } = useTranslation();
  const compact = density === 'compact';
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const { data: session } = useSession();
  const [connectOpen, setConnectOpen] = useState(false);
  const [route, setRoute] = useState<GitHubRoute>(() =>
    selectedRepo ? { kind: 'repo', repo: selectedRepo, tab } : { kind: 'home' },
  );
  const routeRef = useRef(route);
  routeRef.current = route;
  const [history, setHistory] = useState<GitHubRouteHistory>(() => initialRouteHistory(route));
  const historyRef = useRef(history);
  historyRef.current = history;
  const userId = session?.user.id ?? null;
  const setActiveRepo = useAppStore((state) => state.setActiveRepo);

  const status = useQuery({
    ...trpc.integrations.status.queryOptions(),
    enabled: Boolean(session),
  });
  const oauthLinked = status.data?.some((account) => account.providerId === 'github') ?? false;
  const githubAuth = useQuery({
    ...trpc.githubAuth.me.queryOptions(),
    enabled: Boolean(session),
  });
  const ghConnected = githubAuth.data?.state === 'connected';
  const linked = oauthLinked || ghConnected;
  const unread = useQuery({
    ...trpc.integrations.githubUnreadNotificationCount.queryOptions(),
    enabled: Boolean(session) && linked,
    refetchInterval: 60_000,
    retry: false,
  });
  const unreadCount = unread.data?.count ?? 0;

  const disconnect = useMutation(
    trpc.githubAuth.disconnect.mutationOptions({
      onSuccess: () => {
        void queryClient.invalidateQueries(trpc.githubAuth.pathFilter());
        void queryClient.invalidateQueries(trpc.integrations.pathFilter());
        toast.add({ title: 'GitHub disconnected' });
      },
      onError: (error) =>
        toast.add({ title: 'Could not disconnect GitHub', description: error.message }),
    }),
  );

  const applySelection = useCallback(
    (next: GitHubRoute) => {
      if (next.kind === 'repo') {
        onSelectRepo(next.repo);
        onTabChange(next.tab);
      } else if (
        next.kind === 'issue' ||
        next.kind === 'pull' ||
        next.kind === 'file' ||
        next.kind === 'discussion'
      ) {
        onSelectRepo(next.repo);
      }
    },
    [onSelectRepo, onTabChange],
  );

  const navigate = useCallback(
    (next: GitHubRoute) => {
      setRoute(next);
      setHistory((current) => pushRouteHistory(current, next));
      applySelection(next);
    },
    [applySelection],
  );

  const goHistory = useCallback(
    (direction: -1 | 1) => {
      const moved = moveRouteHistory(historyRef.current, direction);
      if (!moved.route) return;
      setHistory(moved.history);
      setRoute(moved.route);
      applySelection(moved.route);
    },
    [applySelection],
  );

  // Last route persists per Dockflow account (panel instance only; the
  // compact sidebar view follows selection instead of restoring).
  const restoredFor = useRef<string | null>(null);
  const skipNextPersist = useRef(false);
  useEffect(() => {
    if (compact || !userId || restoredFor.current === userId) return;
    restoredFor.current = userId;
    if (selectedRepo) return;
    const restored = parsePersistedRoute(localStorage.getItem(persistedRouteKey(userId)));
    if (restored && restored.kind !== 'home') {
      skipNextPersist.current = true;
      navigate(restored);
    }
  }, [compact, userId, selectedRepo, navigate]);
  useEffect(() => {
    if (compact || !userId || restoredFor.current !== userId) return;
    if (skipNextPersist.current) {
      skipNextPersist.current = false;
      return;
    }
    localStorage.setItem(persistedRouteKey(userId), JSON.stringify(route));
  }, [compact, userId, route]);

  const currentRepo = routeRepo(route) ?? selectedRepo;
  const openCreate = useCallback(
    (kind: 'issue' | 'pull') => {
      const repo = routeRepo(routeRef.current) ?? selectedRepo;
      if (!repo) return;
      navigate({ kind: 'repo', repo, tab: kind === 'issue' ? 'issues' : 'pulls' });
      // RepoDetail owns the create dialog; give it a tick to mount when
      // arriving from a thread/file route.
      window.setTimeout(() => {
        window.dispatchEvent(new CustomEvent('dockflow:github-create', { detail: { kind, repo } }));
      }, 100);
    },
    [navigate, selectedRepo],
  );

  const refresh = useCallback(() => {
    void queryClient.invalidateQueries(trpc.integrations.pathFilter());
  }, [queryClient, trpc]);

  const clone = useMutation(
    trpc.repos.clone.mutationOptions({
      onSuccess: (record) => {
        setActiveRepo(record.active);
        void queryClient.invalidateQueries(trpc.repos.pathFilter());
        void queryClient.invalidateQueries(trpc.files.pathFilter());
        void queryClient.invalidateQueries(trpc.git.pathFilter());
        toast.add({
          title: t('repository.clonedIntoWorkspace', {
            repo: record.active.fullName ?? record.active.label,
          }),
          description: t('repository.clonedDescription'),
        });
        openPanel('files');
      },
      onError: (error) =>
        toast.add({ title: t('repository.cloneFailed'), description: error.message }),
    }),
  );
  const cloneRepo = useCallback(
    (fullName: string) => {
      const [owner, repo] = fullName.split('/');
      if (owner && repo) clone.mutate({ owner, repo });
    },
    [clone],
  );

  // Keybindings (rebindable; panel instance only, and only while the
  // Repository panel is the active one so they never steal keys).
  const keyGate = () => !compact && useAppStore.getState().activePanelId === 'github';
  useKeyCommand({
    id: 'github.back',
    label: t('repository.commandBack'),
    category: t('repository.panel'),
    defaultBinding: 'alt+shift+arrowleft',
    handler: () => {
      if (keyGate()) goHistory(-1);
    },
  });
  useKeyCommand({
    id: 'github.forward',
    label: t('repository.commandForward'),
    category: t('repository.panel'),
    defaultBinding: 'alt+shift+arrowright',
    handler: () => {
      if (keyGate()) goHistory(1);
    },
  });
  useKeyCommand({
    id: 'github.new-issue',
    label: t('repository.commandNewIssue'),
    category: t('repository.panel'),
    defaultBinding: 'mod+shift+i',
    handler: () => {
      if (keyGate()) openCreate('issue');
    },
  });
  useKeyCommand({
    id: 'github.notifications',
    label: t('repository.commandNotifications'),
    category: t('repository.panel'),
    defaultBinding: 'mod+shift+g',
    handler: () => {
      if (keyGate()) navigate({ kind: 'notifications' });
    },
  });

  // Omnibar/toolbar deep links arrive as route events.
  useEffect(() => {
    const listener = (event: Event) => {
      const detail = (event as CustomEvent<GitHubRoute>).detail;
      if (detail) navigate(detail);
    };
    window.addEventListener('dockflow:github-route', listener);
    return () => window.removeEventListener('dockflow:github-route', listener);
  }, [navigate]);

  // Repo selector drives selection: the active repo's GitHub identity,
  // or an explicit open-in-app request for an uncloned repo. Each
  // distinct target applies once, so manual selection afterwards sticks.
  const activeRepoFullName = useAppStore((state) => state.activeRepo.fullName);
  const githubRepoRequest = useAppStore((state) => state.githubRepoRequest);
  const appliedRepoTarget = useRef<string | null>(null);
  useEffect(() => {
    const target = githubRepoRequest
      ? `request:${githubRepoRequest.nonce}:${githubRepoRequest.fullName}`
      : activeRepoFullName
        ? `active:${activeRepoFullName}`
        : null;
    if (!target || appliedRepoTarget.current === target) return;
    appliedRepoTarget.current = target;
    const fullName = githubRepoRequest?.fullName ?? activeRepoFullName;
    if (fullName && fullName !== selectedRepo) onSelectRepo(fullName);
  }, [activeRepoFullName, githubRepoRequest, onSelectRepo, selectedRepo]);

  // External selection (omnibar/toolbar/sidebar) drives the route.
  useEffect(() => {
    const current = routeRef.current;
    if (!selectedRepo) return;
    const currentRepo = 'repo' in current ? current.repo : null;
    if (currentRepo !== selectedRepo) {
      const next: GitHubRoute = { kind: 'repo', repo: selectedRepo, tab };
      setRoute(next);
      setHistory((history) => pushRouteHistory(history, next));
    } else if (current.kind === 'repo' && current.tab !== tab) {
      const next: GitHubRoute = { ...current, tab };
      setRoute(next);
      setHistory((history) => pushRouteHistory(history, next));
    }
  }, [selectedRepo, tab]);

  useToolbarContributions('github', {
    menus: {
      panel: {
        label: t('repository.panel'),
        items: [
          {
            id: 'github.notifications',
            label: unreadCount
              ? t('repository.notificationsCount', {
                  count: `${unreadCount}${unread.data?.capped ? '+' : ''}`,
                })
              : t('repository.notifications'),
            icon: Bell,
            disabled: !linked,
            onSelect: () => navigate({ kind: 'notifications' }),
          },
          {
            id: 'github.search',
            label: t('repository.searchGitHub'),
            icon: Search,
            disabled: !linked,
            onSelect: () => navigate({ kind: 'search' }),
          },
          {
            id: 'github.explore',
            label: t('repository.exploreGitHub'),
            icon: Compass,
            disabled: !linked,
            onSelect: () => navigate({ kind: 'explore' }),
          },
          {
            id: 'github.gists',
            label: t('repository.gists'),
            icon: Code2,
            disabled: !linked,
            onSelect: () => navigate({ kind: 'gists' }),
          },
          {
            id: 'github.profile',
            label: t('repository.profile'),
            icon: UserRound,
            disabled: !linked,
            onSelect: () => navigate({ kind: 'profile', login: githubAuth.data?.login ?? '' }),
          },
          {
            id: 'github.account',
            label: t('repository.accountSettings'),
            icon: Settings,
            disabled: !linked,
            onSelect: () => navigate({ kind: 'account' }),
          },
          {
            id: 'github.projects',
            label: t('repository.projects'),
            icon: KanbanSquare,
            disabled: !linked,
            onSelect: () => navigate({ kind: 'projects' }),
          },
          {
            id: 'github.orgs',
            label: t('repository.organizations'),
            icon: Building2,
            disabled: !linked,
            onSelect: () => navigate({ kind: 'orgs' }),
          },
          {
            id: 'github.disconnect',
            label: t('repository.disconnect'),
            icon: Unplug,
            destructive: true,
            separatorBefore: true,
            disabled: !ghConnected || disconnect.isPending,
            onSelect: () => disconnect.mutate(),
          },
        ],
      },
    },
    // Toolbar follows the focused route: history, create, notifications,
    // refresh and clone act on whatever the panel is showing.
    actions: compact
      ? []
      : [
          {
            id: 'github.back',
            label: t('repository.back'),
            icon: ArrowLeft,
            disabled: !canMoveRouteHistory(history, -1),
            onSelect: () => goHistory(-1),
          },
          {
            id: 'github.forward',
            label: t('repository.forward'),
            icon: ArrowRight,
            disabled: !canMoveRouteHistory(history, 1),
            onSelect: () => goHistory(1),
          },
          {
            id: 'github.new-issue',
            label: t('repository.newIssue'),
            icon: CircleDot,
            disabled: !linked || !currentRepo,
            onSelect: () => openCreate('issue'),
          },
          {
            id: 'github.new-pull',
            label: t('repository.newPullRequest'),
            icon: GitPullRequest,
            disabled: !linked || !currentRepo,
            onSelect: () => openCreate('pull'),
          },
          {
            id: 'github.notifications',
            label: unreadCount
              ? t('repository.notificationsCount', { count: unreadCount })
              : t('repository.notifications'),
            icon: Bell,
            disabled: !linked,
            onSelect: () => navigate({ kind: 'notifications' }),
          },
          {
            id: 'github.clone',
            label: t('repository.cloneIntoWorkspace'),
            icon: Download,
            disabled: !linked || !currentRepo || clone.isPending,
            onSelect: () => {
              if (currentRepo) cloneRepo(currentRepo);
            },
          },
          {
            id: 'github.refresh-route',
            label: t('repository.refresh'),
            icon: RefreshCw,
            disabled: !linked,
            onSelect: refresh,
          },
        ],
    status: compact ? [] : [{ id: 'github.route', label: routeLabel(route) }],
  });

  useContextActions(['github-repo', 'github-issue', 'github-pull'], (target) => {
    const repo = target.payload['full-name'] ?? target.payload.repo;
    if (!repo) return null;
    const number = Number(target.payload.number);
    const routeForTarget: GitHubRoute =
      target.type === 'github-issue' && number > 0
        ? { kind: 'issue', repo, number }
        : target.type === 'github-pull' && number > 0
          ? { kind: 'pull', repo, number }
          : { kind: 'repo', repo, tab: 'overview' };
    const url = gitHubRouteUrl(routeForTarget, githubAuth.data?.hostname);
    return [
      {
        id: 'github.open',
        label: t('repository.open'),
        onSelect: () => {
          navigate(routeForTarget);
          onOpenPanel?.();
        },
      },
      {
        id: 'github.copy-url',
        label: t('repository.copyUrl'),
        icon: Copy,
        onSelect: () => void writeClipboardText(url, { source: 'GitHub' }),
      },
      {
        id: 'github.clone',
        label: t('repository.cloneIntoWorkspace'),
        icon: Download,
        disabled: clone.isPending,
        onSelect: () => cloneRepo(repo),
      },
      {
        id: 'github.open-browser-tab',
        label: t('repository.openInBrowserTab'),
        icon: ExternalLink,
        separatorBefore: true,
        onSelect: () => openBrowserTab({ url, title: target.payload.label ?? repo }),
      },
    ];
  });

  // Markdown/README links: connected-host URLs route in-app, everything else
  // opens in Dockflow's Browser tab. Never the external system browser.
  const interceptLinks = (event: MouseEvent) => {
    const anchor = (event.target as HTMLElement).closest('a');
    const href = anchor?.getAttribute('href');
    if (!href || href.startsWith('#')) return;
    event.preventDefault();
    const parsed = parseGitHubUrl(href, githubAuth.data?.hostname);
    if (parsed) navigate(parsed);
    else if (/^https?:\/\//i.test(href)) openBrowserTab({ url: href });
  };

  // Pasting a connected-host URL anywhere in the panel (outside text fields)
  // deep-links in-app instead of doing nothing.
  const interceptPaste = (event: ClipboardEvent) => {
    const target = event.target as HTMLElement;
    if (target.closest('input, textarea, [contenteditable="true"], .monaco-editor')) return;
    const pasted = extractGitHubRouteFromText(
      event.clipboardData.getData('text'),
      githubAuth.data?.hostname,
    );
    if (!pasted) return;
    event.preventDefault();
    navigate(pasted);
  };

  if (!session || isUnauthorized(status.error)) {
    return compact ? (
      <p className="px-2 py-1 text-xs text-muted-foreground">{t('repository.signInForGitHub')}</p>
    ) : (
      <SignInRequired />
    );
  }
  if (status.isPending || githubAuth.isPending) {
    return (
      <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-2 p-2">
        <Skeleton className="h-5 w-2/3" />
        <Skeleton className="h-4 w-1/2" />
        <Skeleton className="h-4 w-3/4" />
      </div>
    );
  }
  if (!linked) {
    return (
      <>
        {compact ? (
          <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-2 px-2 py-2">
            <p className="text-xs text-muted-foreground">{t('repository.notConnectedCompact')}</p>
            <Button
              size="sm"
              className="h-7 justify-self-start"
              onClick={() => setConnectOpen(true)}
            >
              <BrandIcon icon={siGithub} className="size-4" />
              {t('repository.connect')}
            </Button>
          </div>
        ) : (
          <PanelEmpty
            icon={<BrandIcon icon={siGithub} className="size-6" />}
            title={t('repository.notConnected')}
            description={t('repository.notConnectedDescription')}
          >
            <Button onClick={() => setConnectOpen(true)}>
              <BrandIcon icon={siGithub} className="size-4" />
              {t('repository.connect')}
            </Button>
          </PanelEmpty>
        )}
        <GitHubConnectDialog open={connectOpen} onOpenChange={setConnectOpen} />
      </>
    );
  }

  const identity = (
    <div
      className={cn(
        'flex w-full min-w-0 shrink-0 flex-wrap items-center gap-2 text-xs',
        compact ? 'px-2 pt-2' : 'border-b px-3 py-1.5',
      )}
    >
      {ghConnected ? (
        <>
          <Avatar className="size-5 rounded-md">
            {githubAuth.data?.avatarUrl ? (
              <AvatarImage src={githubAuth.data.avatarUrl} alt="" />
            ) : null}
            <AvatarFallback className="rounded-md text-micro">
              {githubAuth.data?.login?.slice(0, 2).toUpperCase() ?? 'GH'}
            </AvatarFallback>
          </Avatar>
          <span className="min-w-0 truncate font-medium">@{githubAuth.data?.login}</span>
          {!compact ? (
            <span className="text-muted-foreground">{t('repository.viaCli')}</span>
          ) : null}
        </>
      ) : (
        <span className="font-medium">GitHub</span>
      )}
      <span className="ml-auto flex shrink-0 items-center gap-1">
        <Button
          size="sm"
          variant="ghost"
          className="h-7 px-1.5"
          aria-label={t('repository.back')}
          disabled={!canMoveRouteHistory(history, -1)}
          onClick={() => goHistory(-1)}
        >
          <ArrowLeft className="size-3.5" />
        </Button>
        <Button
          size="sm"
          variant="ghost"
          className="h-7 px-1.5"
          aria-label={t('repository.forward')}
          disabled={!canMoveRouteHistory(history, 1)}
          onClick={() => goHistory(1)}
        >
          <ArrowRight className="size-3.5" />
        </Button>
        <Button
          size="sm"
          variant="ghost"
          className="h-7 px-1.5"
          onClick={() => navigate({ kind: 'home' })}
        >
          <Home className="size-3.5" /> {t('repository.repositories')}
        </Button>
        <Button
          size="sm"
          variant="ghost"
          className="h-7 px-1.5"
          onClick={() => navigate({ kind: 'notifications' })}
        >
          <Bell className="size-3.5" /> {t('repository.notifications')}
          {unreadCount ? (
            <span className="rounded-full bg-primary px-1 text-micro leading-3.5 text-primary-foreground">
              {unreadCount}
              {unread.data?.capped ? '+' : ''}
            </span>
          ) : null}
        </Button>
        <Button
          size="sm"
          variant="ghost"
          className="h-7 px-1.5"
          onClick={() => navigate({ kind: 'search' })}
        >
          <Search className="size-3.5" /> {t('repository.search')}
        </Button>
        <Button
          size="sm"
          variant="ghost"
          className="h-7 px-1.5"
          onClick={() => navigate({ kind: 'explore' })}
        >
          <Compass className="size-3.5" /> {t('repository.explore')}
        </Button>
        <Button
          size="sm"
          variant="ghost"
          className="h-7 px-1.5"
          onClick={() => navigate({ kind: 'gists' })}
        >
          <Code2 className="size-3.5" /> {t('repository.gists')}
        </Button>
        <Button
          size="sm"
          variant="ghost"
          className="h-7 px-1.5"
          onClick={() => navigate({ kind: 'orgs' })}
        >
          <Building2 className="size-3.5" /> {t('repository.orgs')}
        </Button>
        <Button
          size="sm"
          variant="ghost"
          className="h-7 px-1.5"
          onClick={() => navigate({ kind: 'projects' })}
        >
          <KanbanSquare className="size-3.5" /> {t('repository.projects')}
        </Button>
        <Button
          size="sm"
          variant="ghost"
          className="h-7 px-1.5"
          onClick={() => navigate({ kind: 'profile', login: githubAuth.data?.login ?? '' })}
        >
          <UserRound className="size-3.5" /> {t('repository.profile')}
        </Button>
        <Button
          size="sm"
          variant="ghost"
          className="h-7 px-1.5"
          onClick={() => navigate({ kind: 'account' })}
        >
          <Settings className="size-3.5" /> {t('repository.account')}
        </Button>
        {compact && onOpenPanel ? (
          <Button size="sm" variant="ghost" className="h-7 px-1.5" onClick={onOpenPanel}>
            {t('repository.openTab')}
          </Button>
        ) : null}
      </span>
    </div>
  );

  const detail =
    route.kind === 'notifications' ? (
      <Notifications navigate={navigate} />
    ) : route.kind === 'search' ? (
      <GlobalSearch initialQuery={route.query} initialType={route.type} navigate={navigate} />
    ) : route.kind === 'explore' ? (
      <ExploreView section={route.section} navigate={navigate} />
    ) : route.kind === 'gists' ? (
      <GistList navigate={navigate} />
    ) : route.kind === 'gist' ? (
      <GistDetail id={route.id} navigate={navigate} />
    ) : route.kind === 'orgs' ? (
      <OrgList navigate={navigate} />
    ) : route.kind === 'org' ? (
      <OrgDetail org={route.org} navigate={navigate} />
    ) : route.kind === 'projects' ? (
      <ProjectList scope={route.scope} owner={route.owner} repo={route.repo} navigate={navigate} />
    ) : route.kind === 'project' ? (
      <ProjectDetail id={route.id} owner={route.owner} number={route.number} navigate={navigate} />
    ) : route.kind === 'account' ? (
      <AccountSettings navigate={navigate} />
    ) : route.kind === 'profile' ? (
      <ProfileView login={route.login} navigate={navigate} />
    ) : route.kind === 'discussion' ? (
      <DiscussionDetail fullName={route.repo} number={route.number} navigate={navigate} />
    ) : route.kind === 'issue' ? (
      <IssueDetail fullName={route.repo} number={route.number} navigate={navigate} />
    ) : route.kind === 'pull' ? (
      <PullDetail fullName={route.repo} number={route.number} navigate={navigate} />
    ) : route.kind === 'file' ? (
      <FileDetail
        fullName={route.repo}
        path={route.path}
        refName={route.ref}
        line={route.line}
        highlight={route.highlight}
        navigate={navigate}
      />
    ) : route.kind === 'repo' ? (
      <RepoDetail fullName={route.repo} tab={route.tab} navigate={navigate} />
    ) : null;

  if (compact) {
    return (
      <div
        className="flex h-full min-h-0 w-full min-w-0 flex-col"
        onClickCapture={interceptLinks}
        onPasteCapture={interceptPaste}
      >
        {identity}
        {route.kind === 'home' ? (
          <RepoList compact selectedRepo={selectedRepo} navigate={navigate} />
        ) : (
          detail
        )}
        <GitHubConnectDialog open={connectOpen} onOpenChange={setConnectOpen} />
      </div>
    );
  }

  return (
    <div
      className="flex h-full min-h-0 w-full min-w-0 flex-col"
      onClickCapture={interceptLinks}
      onPasteCapture={interceptPaste}
    >
      {identity}
      <div className="flex min-h-0 min-w-0 flex-1">
        <div className="flex w-80 shrink-0 flex-col border-r border-border">
          <RepoList compact={false} selectedRepo={selectedRepo} navigate={navigate} />
        </div>
        <div className="flex min-w-0 flex-1 flex-col">
          {detail ?? (
            <PanelEmpty
              icon={<Github className="size-6" />}
              title={t('repository.selectRepository')}
              description={t('repository.selectRepositoryDescription')}
            />
          )}
        </div>
      </div>
      <GitHubConnectDialog open={connectOpen} onOpenChange={setConnectOpen} />
    </div>
  );
}
