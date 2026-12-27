import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { cn } from 'cn';
import {
  Bell,
  Building2,
  Code2,
  ExternalLink,
  Home,
  KanbanSquare,
  Search,
  Settings,
  Unplug,
  UserRound,
} from 'lucide-react';
import { type MouseEvent, useCallback, useEffect, useRef, useState } from 'react';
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
import { useToolbarContributions } from '@/lib/toolbar';
import { useTRPC } from '@/lib/trpc';
import { useAppStore } from '@/store/app-store';
import { AccountSettings } from './github/account';
import { FileDetail } from './github/code';
import { DiscussionDetail } from './github/discussions';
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
  density?: DensityVariant;
  selectedRepo: string | null;
  onSelectRepo: (repo: string | null) => void;
  tab: GitHubTab;
  onTabChange: (tab: GitHubTab) => void;
  /** Compact only: "open in GitHub tab" affordance. */
  onOpenPanel?: () => void;
}) {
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

  const navigate = useCallback(
    (next: GitHubRoute) => {
      setRoute(next);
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
      setRoute({ kind: 'repo', repo: selectedRepo, tab });
    } else if (current.kind === 'repo' && current.tab !== tab) {
      setRoute({ ...current, tab });
    }
  }, [selectedRepo, tab]);

  useToolbarContributions('github', {
    menus: {
      panel: {
        label: 'Repository',
        items: [
          {
            id: 'github.notifications',
            label: unreadCount
              ? `Notifications (${unreadCount}${unread.data?.capped ? '+' : ''})`
              : 'Notifications',
            icon: Bell,
            disabled: !linked,
            onSelect: () => navigate({ kind: 'notifications' }),
          },
          {
            id: 'github.search',
            label: 'Search GitHub',
            icon: Search,
            disabled: !linked,
            onSelect: () => navigate({ kind: 'search' }),
          },
          {
            id: 'github.gists',
            label: 'Gists',
            icon: Code2,
            disabled: !linked,
            onSelect: () => navigate({ kind: 'gists' }),
          },
          {
            id: 'github.profile',
            label: 'Profile',
            icon: UserRound,
            disabled: !linked,
            onSelect: () => navigate({ kind: 'profile', login: githubAuth.data?.login ?? '' }),
          },
          {
            id: 'github.account',
            label: 'Account settings',
            icon: Settings,
            disabled: !linked,
            onSelect: () => navigate({ kind: 'account' }),
          },
          {
            id: 'github.projects',
            label: 'Projects',
            icon: KanbanSquare,
            disabled: !linked,
            onSelect: () => navigate({ kind: 'projects' }),
          },
          {
            id: 'github.orgs',
            label: 'Organizations',
            icon: Building2,
            disabled: !linked,
            onSelect: () => navigate({ kind: 'orgs' }),
          },
          {
            id: 'github.disconnect',
            label: 'Disconnect GitHub',
            icon: Unplug,
            destructive: true,
            separatorBefore: true,
            disabled: !ghConnected || disconnect.isPending,
            onSelect: () => disconnect.mutate(),
          },
        ],
      },
    },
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
    const url = gitHubRouteUrl(routeForTarget);
    return [
      {
        id: 'github.open',
        label: 'Open',
        onSelect: () => {
          navigate(routeForTarget);
          onOpenPanel?.();
        },
      },
      {
        id: 'github.copy-url',
        label: 'Copy GitHub URL',
        icon: Copy,
        onSelect: () => void writeClipboardText(url, { source: 'GitHub' }),
      },
      {
        id: 'github.open-browser-tab',
        label: 'Open in browser tab',
        icon: ExternalLink,
        separatorBefore: true,
        onSelect: () => openBrowserTab({ url, title: target.payload.label ?? repo }),
      },
    ];
  });

  // Markdown/README links: github.com routes in-app, everything else
  // opens in Dockflow's Browser tab. Never the external system browser.
  const interceptLinks = (event: MouseEvent) => {
    const anchor = (event.target as HTMLElement).closest('a');
    const href = anchor?.getAttribute('href');
    if (!href || href.startsWith('#')) return;
    event.preventDefault();
    const parsed = parseGitHubUrl(href);
    if (parsed) navigate(parsed);
    else if (/^https?:\/\//i.test(href)) openBrowserTab({ url: href });
  };

  if (!session || isUnauthorized(status.error)) {
    return compact ? (
      <p className="px-2 py-1 text-xs text-muted-foreground">Sign in for GitHub.</p>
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
            <p className="text-xs text-muted-foreground">
              GitHub not connected. Connect with a one-time device code to browse repositories,
              issues, pull requests and notifications here.
            </p>
            <Button
              size="sm"
              className="h-7 justify-self-start"
              onClick={() => setConnectOpen(true)}
            >
              <BrandIcon icon={siGithub} className="size-4" />
              Connect GitHub
            </Button>
          </div>
        ) : (
          <PanelEmpty
            icon={<BrandIcon icon={siGithub} className="size-6" />}
            title="GitHub not connected"
            description="Connect with a one-time device code (no OAuth app needed), or link GitHub from the account menu. Repositories, code, issues, pull requests, actions, releases and notifications all open here, in-app."
          >
            <Button onClick={() => setConnectOpen(true)}>
              <BrandIcon icon={siGithub} className="size-4" />
              Connect GitHub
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
            <AvatarFallback className="rounded-md text-[9px]">
              {githubAuth.data?.login?.slice(0, 2).toUpperCase() ?? 'GH'}
            </AvatarFallback>
          </Avatar>
          <span className="min-w-0 truncate font-medium">@{githubAuth.data?.login}</span>
          {!compact ? <span className="text-muted-foreground">via GitHub CLI</span> : null}
        </>
      ) : (
        <span className="font-medium">GitHub</span>
      )}
      <span className="ml-auto flex shrink-0 items-center gap-1">
        <Button
          size="sm"
          variant="ghost"
          className="h-7 px-1.5"
          onClick={() => navigate({ kind: 'home' })}
        >
          <Home className="size-3.5" /> Repositories
        </Button>
        <Button
          size="sm"
          variant="ghost"
          className="h-7 px-1.5"
          onClick={() => navigate({ kind: 'notifications' })}
        >
          <Bell className="size-3.5" /> Notifications
          {unreadCount ? (
            <span className="rounded-full bg-primary px-1 text-[9px] leading-3.5 text-primary-foreground">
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
          <Search className="size-3.5" /> Search
        </Button>
        <Button
          size="sm"
          variant="ghost"
          className="h-7 px-1.5"
          onClick={() => navigate({ kind: 'gists' })}
        >
          <Code2 className="size-3.5" /> Gists
        </Button>
        <Button
          size="sm"
          variant="ghost"
          className="h-7 px-1.5"
          onClick={() => navigate({ kind: 'orgs' })}
        >
          <Building2 className="size-3.5" /> Orgs
        </Button>
        <Button
          size="sm"
          variant="ghost"
          className="h-7 px-1.5"
          onClick={() => navigate({ kind: 'projects' })}
        >
          <KanbanSquare className="size-3.5" /> Projects
        </Button>
        <Button
          size="sm"
          variant="ghost"
          className="h-7 px-1.5"
          onClick={() => navigate({ kind: 'profile', login: githubAuth.data?.login ?? '' })}
        >
          <UserRound className="size-3.5" /> Profile
        </Button>
        <Button
          size="sm"
          variant="ghost"
          className="h-7 px-1.5"
          onClick={() => navigate({ kind: 'account' })}
        >
          <Settings className="size-3.5" /> Account
        </Button>
        {compact && onOpenPanel ? (
          <Button size="sm" variant="ghost" className="h-7 px-1.5" onClick={onOpenPanel}>
            Open tab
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
      <FileDetail fullName={route.repo} path={route.path} refName={route.ref} navigate={navigate} />
    ) : route.kind === 'repo' ? (
      <RepoDetail fullName={route.repo} tab={route.tab} navigate={navigate} />
    ) : null;

  if (compact) {
    return (
      <div className="flex h-full min-h-0 w-full min-w-0 flex-col" onClickCapture={interceptLinks}>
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
    <div className="flex h-full min-h-0 w-full min-w-0 flex-col" onClickCapture={interceptLinks}>
      {identity}
      <div className="flex min-h-0 min-w-0 flex-1">
        <div className="flex w-80 shrink-0 flex-col border-r border-border">
          <RepoList compact={false} selectedRepo={selectedRepo} navigate={navigate} />
        </div>
        <div className="flex min-w-0 flex-1 flex-col">
          {detail ?? (
            <PanelEmpty
              icon={<Github className="size-6" />}
              title="Select a repository"
              description="Every repository you can access is listed on the left. Open one for its code, issues, pull requests, actions and releases — all in-app."
            />
          )}
        </div>
      </div>
      <GitHubConnectDialog open={connectOpen} onOpenChange={setConnectOpen} />
    </div>
  );
}
