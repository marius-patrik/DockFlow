/** Extracted from ../GitHubBrowser.tsx (ratchet split): GitHub browser routing, session and navigation hook. Behavior preserved verbatim. */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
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
import { Copy } from '@/components/AnimatedIcon';
import { toast } from '@/components/ui/toast';
import type { DensityVariant } from '@/components/WorkspaceSearch';
import { readScopedMirror } from '@/lib/account-mirror/read-scoped-mirror';
import { writeScopedMirror } from '@/lib/account-mirror/write-scoped-mirror';
import { useSession } from '@/lib/auth-client';
import { openBrowserTab } from '@/lib/browser-engine';
import { canMoveRouteHistory } from '@/lib/can-move-route-history';
import { fireAndForget } from '@/lib/caught-error/fire-and-forget';
import { writeClipboardText } from '@/lib/clipboard';
import { extractGitHubRouteFromText } from '@/lib/extract-git-hub-route-from-text';
import { gitHubRouteUrl } from '@/lib/git-hub-route-url';
import type { GitHubRepoTab, GitHubRoute } from '@/lib/github-route';
import { type GitHubRouteHistory, PERSISTED_ROUTE_STORAGE_KEY } from '@/lib/github-shell';
import { initialRouteHistory } from '@/lib/initial-route-history';
import { openPanel } from '@/lib/layout';
import { moveRouteHistory } from '@/lib/move-route-history';
import { classifyGitHubState } from '@/lib/panel-ux/classify-github-state';
import { githubQuotaNotice } from '@/lib/panel-ux/github-quota-notice';
import { parseGitHubUrl } from '@/lib/parse-git-hub-url';
import { parsePersistedRoute } from '@/lib/parse-persisted-route';
import { pushRouteHistory } from '@/lib/push-route-history';
import { routeLabel } from '@/lib/route-label';
import { routeRepo } from '@/lib/route-repo';
import { useTRPC } from '@/lib/trpc';
import { useContextActions } from '@/lib/use-context-actions';
import { useKeyCommand } from '@/lib/use-key-command';
import { useToolbarContributions } from '@/lib/use-toolbar-contributions';
import { useAppStore } from '@/store/app-store';

export type GitHubTab = GitHubRepoTab;

export function useGitHubBrowser({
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
  onOpenPanel?: (() => void) | undefined;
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
  // Honest connection state (§20 GitHub): offline / rate-limited / error
  // banner instead of silently stale data.
  const rateLimit = useQuery({
    ...trpc.integrations.githubRateLimit.queryOptions(),
    enabled: Boolean(session) && linked,
    retry: false,
    refetchInterval: 60_000,
  });
  const [online, setOnline] = useState(() => typeof navigator === 'undefined' || navigator.onLine);
  useEffect(() => {
    const update = () => setOnline(navigator.onLine);
    window.addEventListener('online', update);
    window.addEventListener('offline', update);
    return () => {
      window.removeEventListener('online', update);
      window.removeEventListener('offline', update);
    };
  }, []);
  const quotaNotice = githubQuotaNotice(rateLimit.data);
  const connectionState = classifyGitHubState({
    online,
    errorMessage:
      status.error?.message ??
      githubAuth.error?.message ??
      unread.error?.message ??
      rateLimit.error?.message ??
      null,
    coreRemaining: quotaNotice.exhausted.length > 0 ? 0 : (rateLimit.data?.core.remaining ?? null),
  });

  const disconnect = useMutation(
    trpc.githubAuth.disconnect.mutationOptions({
      onSuccess: () => {
        fireAndForget(
          'refresh GitHub auth queries after disconnecting',
          queryClient.invalidateQueries(trpc.githubAuth.pathFilter()),
        );
        fireAndForget(
          'refresh GitHub integration queries after disconnecting',
          queryClient.invalidateQueries(trpc.integrations.pathFilter()),
        );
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

  // Last route persists per server+account via the scoped mirror
  // (panel instance only; the
  // compact sidebar view follows selection instead of restoring).
  const restoredFor = useRef<string | null>(null);
  const skipNextPersist = useRef(false);
  useEffect(() => {
    if (compact || !userId || restoredFor.current === userId) return;
    restoredFor.current = userId;
    if (selectedRepo) return;
    const restored = parsePersistedRoute(readScopedMirror(PERSISTED_ROUTE_STORAGE_KEY));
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
    writeScopedMirror(PERSISTED_ROUTE_STORAGE_KEY, JSON.stringify(route));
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
    fireAndForget(
      'refresh GitHub integration queries',
      queryClient.invalidateQueries(trpc.integrations.pathFilter()),
    );
  }, [queryClient, trpc]);

  const clone = useMutation(
    trpc.repos.clone.mutationOptions({
      onSuccess: (record) => {
        setActiveRepo(record.active);
        fireAndForget(
          'refresh repository queries after cloning',
          queryClient.invalidateQueries(trpc.repos.pathFilter()),
        );
        fireAndForget(
          'refresh file queries after cloning',
          queryClient.invalidateQueries(trpc.files.pathFilter()),
        );
        fireAndForget(
          'refresh git queries after cloning',
          queryClient.invalidateQueries(trpc.git.pathFilter()),
        );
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
                  count: unreadCount,
                  suffix: unread.data?.capped ? '+' : '',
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
            id: 'github.home',
            label: t('repository.repositories'),
            icon: Home,
            disabled: !linked,
            onSelect: () => navigate({ kind: 'home' }),
          },
          {
            id: 'github.navigate',
            label: t('repository.navigate', { defaultValue: 'Go to' }),
            icon: Compass,
            disabled: !linked,
            submenu: [
              {
                id: 'github.nav-search',
                label: t('repository.search'),
                icon: Search,
                onSelect: () => navigate({ kind: 'search' }),
              },
              {
                id: 'github.nav-explore',
                label: t('repository.explore'),
                icon: Compass,
                onSelect: () => navigate({ kind: 'explore' }),
              },
              {
                id: 'github.nav-gists',
                label: t('repository.gists'),
                icon: Code2,
                onSelect: () => navigate({ kind: 'gists' }),
              },
              {
                id: 'github.nav-orgs',
                label: t('repository.orgs'),
                icon: Building2,
                onSelect: () => navigate({ kind: 'orgs' }),
              },
              {
                id: 'github.nav-projects',
                label: t('repository.projects'),
                icon: KanbanSquare,
                onSelect: () => navigate({ kind: 'projects' }),
              },
              {
                id: 'github.nav-profile',
                label: t('repository.profile'),
                icon: UserRound,
                onSelect: () => navigate({ kind: 'profile', login: githubAuth.data?.login ?? '' }),
              },
              {
                id: 'github.nav-account',
                label: t('repository.account'),
                icon: Settings,
                onSelect: () => navigate({ kind: 'account' }),
              },
            ],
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
  return {
    t,
    compact,
    session,
    connectOpen,
    setConnectOpen,
    route,
    history,
    status,
    githubAuth,
    ghConnected,
    linked,
    unread,
    unreadCount,
    connectionState,
    quotaNotice,
    navigate,
    goHistory,
    interceptLinks,
    interceptPaste,
    selectedRepo,
    onOpenPanel,
  };
}
