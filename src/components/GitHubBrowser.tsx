import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CircleDot, ExternalLink, Unplug } from 'lucide-react';
import { useState } from 'react';
import { siGithub } from 'simple-icons';
import { Copy, Github, GitPullRequest, Lock, RefreshCw } from '@/components/AnimatedIcon';
import { GitHubConnectDialog } from '@/components/GitHubConnectDialog';
import { isUnauthorized, PanelEmpty, PanelError, SignInRequired } from '@/components/PanelStates';
import { Tip } from '@/components/Tip';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuSeparator,
  ContextMenuTrigger,
} from '@/components/ui/context-menu';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Skeleton } from '@/components/ui/skeleton';
import { Tabs, TabsContent } from '@/components/ui/tabs';
import { toast } from '@/components/ui/toast';
import type { DensityVariant } from '@/components/WorkspaceSearch';
import { useSession } from '@/lib/auth-client';
import { writeClipboardText } from '@/lib/clipboard';
import { BrandIcon } from '@/lib/file-icons';
import { useTRPC } from '@/lib/trpc';
import { cn } from '@/lib/utils';

export type GitHubTab = 'issues' | 'pulls';

/**
 * Unified GitHub browser: ONE component behind the GitHub tab
 * (density="comfortable": repository column + issues/PRs) and the
 * sidebar GitHub view (density="compact": stacked repository list, then
 * issues/PRs with a segmented switch, since the sidebar has no toolbar).
 * Repository/issue/PR rows, connect/disconnect and empty states are
 * shared; selection + tab are controlled by the caller (the tab's
 * toolbar/omnibar drive the same state).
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

  const status = useQuery({
    ...trpc.integrations.status.queryOptions(),
    enabled: Boolean(session),
  });
  const oauthLinked = status.data?.some((account) => account.providerId === 'github') ?? false;
  // GitHub CLI device-flow connection (no OAuth app needed); the server
  // falls back to its stored token when no provider token exists.
  const githubAuth = useQuery({
    ...trpc.githubAuth.me.queryOptions(),
    enabled: Boolean(session),
  });
  const ghConnected = githubAuth.data?.state === 'connected';
  const linked = oauthLinked || ghConnected;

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

  const repos = useQuery({
    ...trpc.integrations.githubRepos.queryOptions(),
    enabled: Boolean(session) && linked,
  });
  const [owner, repo] = selectedRepo?.split('/') ?? [];
  const issues = useQuery({
    ...trpc.integrations.githubIssues.queryOptions({ owner: owner ?? '', repo: repo ?? '' }),
    enabled: Boolean(session) && linked && Boolean(owner && repo),
  });
  const pullRequests = useQuery({
    ...trpc.integrations.githubPullRequests.queryOptions({
      owner: owner ?? '',
      repo: repo ?? '',
    }),
    enabled: Boolean(session) && linked && Boolean(owner && repo),
  });

  const refresh = () => {
    void repos.refetch();
    void issues.refetch();
    void pullRequests.refetch();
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
              GitHub not connected. Connect with a one-time device code to see repositories, issues
              and pull requests here.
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
            description="Connect with a one-time device code (no OAuth app needed), or link GitHub from the account menu. Your repositories, issues and pull requests will show up here."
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

  const repoList = (
    <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-0.5 p-1">
      {repos.isPending ? (
        <>
          <Skeleton className="h-4 w-3/4" />
          <Skeleton className="h-4 w-1/2" />
          <Skeleton className="h-4 w-2/3" />
        </>
      ) : repos.isError ? (
        <PanelError title="Could not load repositories" error={repos.error} />
      ) : repos.data.length === 0 ? (
        <p className="px-1.5 py-1 text-xs text-muted-foreground">No repositories.</p>
      ) : (
        repos.data.map((item) => {
          const active = selectedRepo === item.fullName;
          return (
            <ContextMenu key={item.fullName}>
              <ContextMenuTrigger
                render={
                  <button
                    type="button"
                    data-highlight-active={active || undefined}
                    onClick={() => onSelectRepo(item.fullName)}
                    className={cn(
                      'flex w-full min-w-0 items-center gap-1.5 rounded-md px-1.5 text-left hover:bg-accent',
                      compact ? 'py-1 text-[13px]' : 'py-1.5 text-sm',
                      active && 'bg-accent text-accent-foreground',
                    )}
                  >
                    {item.private ? (
                      <Lock className="size-3.5 shrink-0 text-muted-foreground" />
                    ) : (
                      <Github className="size-3.5 shrink-0 text-muted-foreground" />
                    )}
                    <span className="min-w-0 truncate">{item.fullName}</span>
                    {item.private ? (
                      <Badge variant="outline" className="ml-auto shrink-0 px-1 text-[10px]">
                        private
                      </Badge>
                    ) : null}
                  </button>
                }
              />
              <ContextMenuContent>
                <ContextMenuItem onClick={() => onSelectRepo(item.fullName)}>
                  Show issues &amp; pull requests
                </ContextMenuItem>
                {onOpenPanel ? (
                  <ContextMenuItem
                    onClick={() => {
                      onSelectRepo(item.fullName);
                      onOpenPanel();
                    }}
                  >
                    Open in GitHub tab
                  </ContextMenuItem>
                ) : null}
                <ContextMenuSeparator />
                <ContextMenuItem
                  onClick={() =>
                    window.open(`https://github.com/${item.fullName}`, '_blank', 'noreferrer')
                  }
                >
                  <ExternalLink /> Open on GitHub
                </ContextMenuItem>
                <ContextMenuItem
                  onClick={() => void writeClipboardText(item.fullName, { source: 'Repository' })}
                >
                  <Copy /> Copy repository name
                </ContextMenuItem>
              </ContextMenuContent>
            </ContextMenu>
          );
        })
      )}
    </div>
  );

  const issueList = (
    <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-0.5 p-1">
      {issues.isPending ? (
        <Skeleton className="h-16 w-full" />
      ) : issues.isError ? (
        <PanelError title="Could not load issues" error={issues.error} />
      ) : issues.data.length === 0 ? (
        <p className="px-1.5 py-1 text-xs text-muted-foreground">No open issues.</p>
      ) : (
        issues.data.map((issue) => (
          <a
            key={issue.id}
            href={issue.url}
            target="_blank"
            rel="noreferrer"
            className={cn(
              'flex min-w-0 items-start gap-2 rounded-md px-1.5 hover:bg-accent',
              compact ? 'py-1' : 'py-2',
            )}
          >
            <CircleDot className="mt-0.5 size-4 shrink-0 text-green-500" />
            <span className="min-w-0 flex-1">
              <span className={cn('block truncate', compact ? 'text-[13px]' : 'text-sm')}>
                {issue.title}
              </span>
              <span className="text-xs text-muted-foreground">
                #{issue.number} · {issue.author} · {new Date(issue.updatedAt).toLocaleDateString()}
              </span>
            </span>
            {!compact ? <Badge variant="outline">{issue.state}</Badge> : null}
            <ExternalLink className="size-3.5 shrink-0 text-muted-foreground" />
          </a>
        ))
      )}
    </div>
  );

  const pullList = (
    <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-0.5 p-1">
      {pullRequests.isPending ? (
        <Skeleton className="h-16 w-full" />
      ) : pullRequests.isError ? (
        <PanelError title="Could not load pull requests" error={pullRequests.error} />
      ) : pullRequests.data.length === 0 ? (
        <p className="px-1.5 py-1 text-xs text-muted-foreground">No open pull requests.</p>
      ) : (
        pullRequests.data.map((pr) => (
          <a
            key={pr.id}
            href={pr.url}
            target="_blank"
            rel="noreferrer"
            className={cn(
              'flex min-w-0 items-start gap-2 rounded-md px-1.5 hover:bg-accent',
              compact ? 'py-1' : 'py-2',
            )}
          >
            <GitPullRequest className="mt-0.5 size-4 shrink-0 text-purple-400" />
            <span className="min-w-0 flex-1">
              <span className={cn('block truncate', compact ? 'text-[13px]' : 'text-sm')}>
                {pr.title}
              </span>
              <span className="text-xs text-muted-foreground">
                #{pr.number} · {pr.author} · {new Date(pr.updatedAt).toLocaleDateString()}
              </span>
            </span>
            {pr.draft ? <Badge variant="secondary">draft</Badge> : null}
            {!compact ? <Badge variant="outline">{pr.state}</Badge> : null}
            <ExternalLink className="size-3.5 shrink-0 text-muted-foreground" />
          </a>
        ))
      )}
    </div>
  );

  const identity = ghConnected ? (
    <div
      className={cn(
        'flex w-full min-w-0 shrink-0 items-center gap-2 text-xs',
        compact ? 'px-1.5 pt-1' : 'border-b px-3 py-1.5',
      )}
    >
      <Avatar className="size-5 rounded-md">
        {githubAuth.data?.avatarUrl ? <AvatarImage src={githubAuth.data.avatarUrl} alt="" /> : null}
        <AvatarFallback className="rounded-md text-[9px]">
          {githubAuth.data?.login?.slice(0, 2).toUpperCase() ?? 'GH'}
        </AvatarFallback>
      </Avatar>
      <span className="min-w-0 truncate font-medium">@{githubAuth.data?.login}</span>
      {!compact ? <span className="text-muted-foreground">via GitHub CLI</span> : null}
      <Tip content="Refresh GitHub data">
        <Button
          size="icon"
          variant="ghost"
          className="ml-auto size-6 shrink-0"
          aria-label="Refresh GitHub data"
          onClick={refresh}
        >
          <RefreshCw className="size-3.5" />
        </Button>
      </Tip>
      {compact ? (
        <Tip content="Disconnect GitHub">
          <Button
            size="icon"
            variant="ghost"
            className="size-6 shrink-0 text-muted-foreground"
            aria-label="Disconnect GitHub"
            disabled={disconnect.isPending}
            onClick={() => disconnect.mutate()}
          >
            <Unplug className="size-3.5" />
          </Button>
        </Tip>
      ) : (
        <Button
          variant="ghost"
          size="sm"
          className="h-6 px-2 text-xs text-muted-foreground"
          disabled={disconnect.isPending}
          onClick={() => disconnect.mutate()}
        >
          <Unplug className="size-3.5" />
          Disconnect
        </Button>
      )}
    </div>
  ) : (
    <div
      className={cn(
        'flex w-full min-w-0 shrink-0 items-center text-xs',
        compact ? 'px-1.5 pt-1' : 'px-3 py-1.5',
      )}
    >
      <Tip content="Refresh GitHub data">
        <Button
          size="icon"
          variant="ghost"
          className="ml-auto size-6 shrink-0"
          aria-label="Refresh GitHub data"
          onClick={refresh}
        >
          <RefreshCw className="size-3.5" />
        </Button>
      </Tip>
    </div>
  );

  if (compact) {
    return (
      <div className="flex h-full min-h-0 w-full min-w-0 flex-col">
        {identity}
        <ScrollArea className="min-h-0 min-w-0 flex-1">
          <p className="px-2.5 pt-2 text-[11px] font-medium tracking-wide text-muted-foreground uppercase">
            Repositories
          </p>
          {repoList}
          {selectedRepo ? (
            <>
              <div className="flex min-w-0 items-center gap-1 px-2 pt-2">
                {(
                  [
                    ['issues', 'Issues'],
                    ['pulls', 'Pull requests'],
                  ] as Array<[GitHubTab, string]>
                ).map(([value, label]) => (
                  <button
                    key={value}
                    type="button"
                    data-highlight-active={tab === value || undefined}
                    aria-pressed={tab === value}
                    onClick={() => onTabChange(value)}
                    className={cn(
                      'shrink-0 rounded-md px-2 py-1 text-xs hover:bg-accent',
                      tab === value
                        ? 'bg-accent font-medium text-accent-foreground'
                        : 'text-muted-foreground',
                    )}
                  >
                    {label}
                  </button>
                ))}
                <span className="ml-auto min-w-0 truncate text-[11px] text-muted-foreground">
                  {selectedRepo}
                </span>
              </div>
              {tab === 'issues' ? issueList : pullList}
            </>
          ) : (
            <p className="px-2.5 py-1 text-xs text-muted-foreground">
              Pick a repository to see its issues and pull requests.
            </p>
          )}
        </ScrollArea>
        <GitHubConnectDialog open={connectOpen} onOpenChange={setConnectOpen} />
      </div>
    );
  }

  return (
    <div className="flex h-full min-h-0 w-full min-w-0 flex-col">
      {identity}
      <div className="flex min-h-0 min-w-0 flex-1">
        <div className="flex w-64 shrink-0 flex-col border-r border-border">
          <p className="px-2.5 pt-2 text-[11px] font-medium tracking-wide text-muted-foreground uppercase">
            Repositories
          </p>
          <ScrollArea className="min-h-0 min-w-0 flex-1">{repoList}</ScrollArea>
        </div>
        <div className="flex min-w-0 flex-1 flex-col">
          {!selectedRepo ? (
            <PanelEmpty
              icon={<CircleDot />}
              title="Select a repository"
              description="Pick a repository on the left, or from the GitHub menu in the toolbar."
            />
          ) : (
            <Tabs
              value={tab}
              onValueChange={(value) => onTabChange(value as GitHubTab)}
              className="flex min-h-0 flex-1 flex-col"
            >
              <TabsContent value="issues" className="min-h-0 flex-1">
                <ScrollArea className="h-full min-w-0">{issueList}</ScrollArea>
              </TabsContent>
              <TabsContent value="pulls" className="min-h-0 flex-1">
                <ScrollArea className="h-full min-w-0">{pullList}</ScrollArea>
              </TabsContent>
            </Tabs>
          )}
        </div>
      </div>
      <GitHubConnectDialog open={connectOpen} onOpenChange={setConnectOpen} />
    </div>
  );
}
