import { cn } from 'cn';
import {
  ArrowLeft,
  ArrowRight,
  Bell,
  Building2,
  Code2,
  Compass,
  Home,
  KanbanSquare,
  Search,
  Settings,
  UserRound,
} from 'lucide-react';
import { GitHubConnectDialog } from '@/components/GitHubConnectDialog';
import { isUnauthorized, PanelEmpty, SignInRequired } from '@/components/PanelStates';
import { StaleDataBadge } from '@/components/panel-states/StaleDataBadge';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import type { DensityVariant } from '@/components/WorkspaceSearch';
import { siGithub } from '@/lib/brand-icons';
import { BrandIcon } from '@/lib/file-icons';
import { canMoveRouteHistory } from '@/lib/github-shell';
import { openPanel } from '@/lib/layout';
import type { GitHubTab } from './GitHubBrowser/use-github-browser';
import { useGitHubBrowser } from './GitHubBrowser/use-github-browser';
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

export type { GitHubTab } from './GitHubBrowser/use-github-browser';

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
  const core = useGitHubBrowser({
    density,
    selectedRepo,
    onSelectRepo,
    tab,
    onTabChange,
    onOpenPanel,
  });
  const {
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
    clonePending,
    cancelClone,
  } = core;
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
            kind="offline"
            title={t('repository.notConnected')}
            description={t('repository.notConnectedDescription')}
            primary={{ label: t('repository.connect'), onAction: () => setConnectOpen(true) }}
            secondary={{
              label: t('panelStates.openFiles', { defaultValue: 'Open Explorer' }),
              onAction: () => openPanel('files'),
            }}
          />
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
          <StaleDataBadge updatedAt={status.dataUpdatedAt} />
          {!compact ? (
            <span className="text-muted-foreground">{t('repository.viaCli')}</span>
          ) : null}
        </>
      ) : (
        <span className="font-medium">GitHub</span>
      )}
      {/* Non-compact: navigation lives in the global toolbar; the
          compact sidebar variant keeps its row as sidebar content. */}
      {compact ? (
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
              <span className="rounded-full bg-primary px-1 text-micro leading-badge text-primary-foreground">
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
          {onOpenPanel ? (
            <Button size="sm" variant="ghost" className="h-7 px-1.5" onClick={onOpenPanel}>
              {t('repository.openTab')}
            </Button>
          ) : null}
        </span>
      ) : null}
    </div>
  );

  const cloneBanner = clonePending ? (
    <div
      role="status"
      className="flex shrink-0 flex-wrap items-center gap-2 border-b border-border px-3 py-2 text-sm"
    >
      <span className="min-w-0 flex-1">
        {t('panelStates.cloning', {
          defaultValue: 'Cloning repository\u2026 large repositories can take a minute.',
        })}
      </span>
      <Button size="sm" variant="outline" onClick={cancelClone}>
        {t('panelStates.cancelLoading', { defaultValue: 'Cancel' })}
      </Button>
    </div>
  ) : null;
  const connectionBanner =
    connectionState === 'ok' ? null : (
      <div
        role="status"
        className="shrink-0 border-b border-border bg-muted/60 px-3 py-1.5 text-xs text-muted-foreground"
      >
        {connectionState === 'offline'
          ? t('panelUx.githubOffline')
          : connectionState === 'rate-limited'
            ? quotaNotice.resetsAt
              ? t('panelUx.githubRateLimitedUntil', {
                  quotas: quotaNotice.exhausted
                    .map((name) => t(`panelUx.githubQuota.${name}`))
                    .join(', '),
                  time: new Date(quotaNotice.resetsAt).toLocaleTimeString(),
                })
              : t('panelUx.githubRateLimited')
            : t('panelUx.githubError')}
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
        {cloneBanner}
        {connectionBanner}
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
      {cloneBanner}
      {connectionBanner}
      <div className="flex min-h-0 min-w-0 flex-1">
        <div className="flex w-80 shrink-0 flex-col border-r border-border">
          <RepoList compact={false} selectedRepo={selectedRepo} navigate={navigate} />
        </div>
        <div className="flex min-w-0 flex-1 flex-col">
          {detail ?? (
            <PanelEmpty
              kind="no-results"
              title={t('repository.selectRepository')}
              description={t('repository.selectRepositoryDescription')}
              primary={{
                label: t('panelStates.refresh', { defaultValue: 'Refresh repositories' }),
                onAction: () => void status.refetch(),
              }}
              secondary={{
                label: t('repository.connect'),
                onAction: () => setConnectOpen(true),
              }}
            />
          )}
        </div>
      </div>
      <GitHubConnectDialog open={connectOpen} onOpenChange={setConnectOpen} />
    </div>
  );
}
