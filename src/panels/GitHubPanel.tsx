import { useQuery } from '@tanstack/react-query';
import { CircleDot, ExternalLink, GitPullRequest, Lock } from 'lucide-react';
import { useState } from 'react';
import { siGithub } from 'simple-icons';
import { isUnauthorized, PanelEmpty, PanelError, SignInRequired } from '@/components/PanelStates';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Skeleton } from '@/components/ui/skeleton';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useSession } from '@/lib/auth-client';
import { BrandIcon } from '@/lib/file-icons';
import { useTRPC } from '@/lib/trpc';
import { cn } from '@/lib/utils';

export function GitHubPanel() {
  const trpc = useTRPC();
  const { data: session } = useSession();
  const [selectedRepo, setSelectedRepo] = useState<string | null>(null);

  const status = useQuery({
    ...trpc.integrations.status.queryOptions(),
    enabled: Boolean(session),
  });
  const linked = status.data?.some((account) => account.providerId === 'github') ?? false;

  const viewer = useQuery({
    ...trpc.integrations.githubViewer.queryOptions(),
    enabled: Boolean(session) && linked,
  });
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

  if (!session || isUnauthorized(status.error)) return <SignInRequired />;
  if (status.isPending) {
    return (
      <div className="grid gap-2 p-4">
        <Skeleton className="h-10 w-64" />
        <Skeleton className="h-40 w-full" />
      </div>
    );
  }
  if (!linked) {
    return (
      <PanelEmpty
        icon={<BrandIcon icon={siGithub} className="size-6" />}
        title="GitHub not linked"
        description="Link your GitHub account from the avatar menu in the header (Link GitHub), then your repositories, issues and pull requests will show up here."
      />
    );
  }

  return (
    <div className="flex h-full flex-col bg-background">
      <div className="flex min-h-0 flex-1">
        <div className="flex w-64 shrink-0 flex-col border-r border-border">
          <div className="flex items-center gap-2 px-3 pt-3">
            <BrandIcon icon={siGithub} className="size-6" />
            {viewer.isPending ? (
              <Skeleton className="h-8 w-48" />
            ) : viewer.isError ? (
              <p className="text-sm text-destructive">{viewer.error.message}</p>
            ) : (
              <>
                <Avatar className="size-8">
                  <AvatarImage src={viewer.data.avatarUrl} alt={viewer.data.login} />
                  <AvatarFallback>{viewer.data.login.slice(0, 2).toUpperCase()}</AvatarFallback>
                </Avatar>
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium">
                    {viewer.data.name ?? viewer.data.login}
                  </p>
                  <a
                    href={viewer.data.url}
                    target="_blank"
                    rel="noreferrer"
                    className="text-xs text-muted-foreground hover:underline"
                  >
                    @{viewer.data.login}
                  </a>
                </div>
              </>
            )}
          </div>

          <p className="px-3 pb-1 pt-3 text-xs font-medium uppercase tracking-wide text-muted-foreground">
            Repositories
          </p>
          <ScrollArea className="min-h-0 flex-1">
            <div className="grid gap-0.5 p-1.5">
              {repos.isPending ? (
                <>
                  <Skeleton className="h-8 w-full" />
                  <Skeleton className="h-8 w-full" />
                  <Skeleton className="h-8 w-full" />
                </>
              ) : repos.isError ? (
                <PanelError title="Could not load repositories" error={repos.error} />
              ) : repos.data.length === 0 ? (
                <p className="px-2 py-1 text-sm text-muted-foreground">No repositories.</p>
              ) : (
                repos.data.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setSelectedRepo(item.fullName)}
                    className={cn(
                      'flex items-center gap-1.5 rounded-md px-2 py-1.5 text-left text-sm hover:bg-accent',
                      selectedRepo === item.fullName && 'bg-accent text-accent-foreground',
                    )}
                  >
                    <span className="min-w-0 flex-1 truncate">{item.fullName}</span>
                    {item.private ? (
                      <Lock className="size-3.5 shrink-0 text-muted-foreground" />
                    ) : null}
                  </button>
                ))
              )}
            </div>
          </ScrollArea>
        </div>

        <div className="flex min-w-0 flex-1 flex-col">
          {!selectedRepo ? (
            <PanelEmpty
              icon={<CircleDot />}
              title="Select a repository"
              description="Issues and pull requests for the selected repository will appear here."
            />
          ) : (
            <Tabs defaultValue="issues" className="flex min-h-0 flex-1 flex-col">
              <div className="flex items-center gap-2 px-3 pt-2">
                <span className="min-w-0 truncate text-sm font-medium">{selectedRepo}</span>
                <TabsList className="ml-auto">
                  <TabsTrigger value="issues">Issues</TabsTrigger>
                  <TabsTrigger value="pulls">Pull requests</TabsTrigger>
                </TabsList>
              </div>
              <TabsContent value="issues" className="min-h-0 flex-1">
                <ScrollArea className="h-full">
                  <div className="grid gap-1 p-2">
                    {issues.isPending ? (
                      <Skeleton className="h-24 w-full" />
                    ) : issues.isError ? (
                      <PanelError title="Could not load issues" error={issues.error} />
                    ) : issues.data.length === 0 ? (
                      <p className="p-2 text-sm text-muted-foreground">No open issues.</p>
                    ) : (
                      issues.data.map((issue) => (
                        <a
                          key={issue.id}
                          href={issue.url}
                          target="_blank"
                          rel="noreferrer"
                          className="flex items-start gap-2 rounded-md px-2 py-2 hover:bg-accent"
                        >
                          <CircleDot className="mt-0.5 size-4 shrink-0 text-green-500" />
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-sm">{issue.title}</span>
                            <span className="text-xs text-muted-foreground">
                              #{issue.number} · {issue.author} ·{' '}
                              {new Date(issue.updatedAt).toLocaleDateString()}
                            </span>
                          </span>
                          <Badge variant="outline">{issue.state}</Badge>
                          <ExternalLink className="size-3.5 shrink-0 text-muted-foreground" />
                        </a>
                      ))
                    )}
                  </div>
                </ScrollArea>
              </TabsContent>
              <TabsContent value="pulls" className="min-h-0 flex-1">
                <ScrollArea className="h-full">
                  <div className="grid gap-1 p-2">
                    {pullRequests.isPending ? (
                      <Skeleton className="h-24 w-full" />
                    ) : pullRequests.isError ? (
                      <PanelError title="Could not load pull requests" error={pullRequests.error} />
                    ) : pullRequests.data.length === 0 ? (
                      <p className="p-2 text-sm text-muted-foreground">No open pull requests.</p>
                    ) : (
                      pullRequests.data.map((pr) => (
                        <a
                          key={pr.id}
                          href={pr.url}
                          target="_blank"
                          rel="noreferrer"
                          className="flex items-start gap-2 rounded-md px-2 py-2 hover:bg-accent"
                        >
                          <GitPullRequest className="mt-0.5 size-4 shrink-0 text-purple-400" />
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-sm">{pr.title}</span>
                            <span className="text-xs text-muted-foreground">
                              #{pr.number} · {pr.author} ·{' '}
                              {new Date(pr.updatedAt).toLocaleDateString()}
                            </span>
                          </span>
                          {pr.draft ? <Badge variant="secondary">draft</Badge> : null}
                          <Badge variant="outline">{pr.state}</Badge>
                          <ExternalLink className="size-3.5 shrink-0 text-muted-foreground" />
                        </a>
                      ))
                    )}
                  </div>
                </ScrollArea>
              </TabsContent>
            </Tabs>
          )}
        </div>
      </div>
    </div>
  );
}
