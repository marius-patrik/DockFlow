import { useQuery } from '@tanstack/react-query';
import { CircleDot, ExternalLink } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { siGithub } from 'simple-icons';
import {
  Github,
  GitPullRequest,
  GitPullRequest as GitPullRequestAnimated,
  Lock,
  Lock as LockAnimated,
  RefreshCw,
} from '@/components/AnimatedIcon';
import { isUnauthorized, PanelEmpty, PanelError, SignInRequired } from '@/components/PanelStates';
import { Badge } from '@/components/ui/badge';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Skeleton } from '@/components/ui/skeleton';
import { Tabs, TabsContent } from '@/components/ui/tabs';
import { useSession } from '@/lib/auth-client';
import { BrandIcon } from '@/lib/file-icons';
import { useOmnibarContribution } from '@/lib/omnibar';
import { useToolbarContributions } from '@/lib/toolbar';
import { useTRPC } from '@/lib/trpc';

export function GitHubPanel() {
  const { t } = useTranslation();
  const trpc = useTRPC();
  const { data: session } = useSession();
  const [selectedRepo, setSelectedRepo] = useState<string | null>(null);
  const [tab, setTab] = useState('issues');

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

  // Omnibar: repository + loaded issue/PR search (no server search
  // endpoint); selecting a repo opens it here, an issue/PR opens its URL.
  // Withdrawn entirely while GitHub is not linked (global fallback).
  useOmnibarContribution(
    'github',
    linked
      ? {
          placeholder: t('omnibar.githubPlaceholder', {
            defaultValue: 'Search repositories, issues and pull requests…',
          }),
          modeLabel: t('github'),
          icon: Github,
          emptySuggestionsLabel: t('omnibar.noSuggestions', { defaultValue: 'No matches' }),
          suggestions: (query) => {
            const needle = query.trim().toLowerCase();
            const matches = (text: string) => !needle || text.toLowerCase().includes(needle);
            const repoSuggestions = (repos.data ?? [])
              .filter((item) => matches(item.fullName))
              .slice(0, 8)
              .map((item) => ({
                id: `github-repo:${item.fullName}`,
                label: item.fullName,
                description: item.private ? 'private' : undefined,
                icon: item.private ? LockAnimated : Github,
                group: 'Repositories',
                onSelect: () => setSelectedRepo(item.fullName),
              }));
            const issueSuggestions = (issues.data ?? [])
              .filter((issue) => matches(issue.title) || matches(`#${issue.number}`))
              .slice(0, 5)
              .map((issue) => ({
                id: `github-issue:${issue.id}`,
                label: issue.title,
                description: `#${issue.number} · ${issue.author} · ${selectedRepo ?? ''}`,
                icon: Github,
                group: 'Issues',
                onSelect: () => window.open(issue.url, '_blank', 'noreferrer'),
              }));
            const prSuggestions = (pullRequests.data ?? [])
              .filter((pr) => matches(pr.title) || matches(`#${pr.number}`))
              .slice(0, 5)
              .map((pr) => ({
                id: `github-pr:${pr.id}`,
                label: pr.title,
                description: `#${pr.number} · ${pr.author} · ${selectedRepo ?? ''}`,
                icon: GitPullRequestAnimated,
                group: 'Pull requests',
                onSelect: () => window.open(pr.url, '_blank', 'noreferrer'),
              }));
            return [...repoSuggestions, ...issueSuggestions, ...prSuggestions];
          },
          onSubmit: (value) => {
            const needle = value.trim().toLowerCase();
            const repo = (repos.data ?? []).find((item) =>
              item.fullName.toLowerCase().includes(needle),
            );
            if (repo) setSelectedRepo(repo.fullName);
          },
        }
      : null,
  );

  useToolbarContributions('github', {
    menus: {
      view: [
        {
          id: 'github.view',
          label: 'GitHub view',
          submenu: [
            {
              id: 'github.view.issues',
              label: 'Issues',
              checked: tab === 'issues',
              onSelect: () => setTab('issues'),
            },
            {
              id: 'github.view.pulls',
              label: 'Pull requests',
              checked: tab === 'pulls',
              onSelect: () => setTab('pulls'),
            },
          ],
        },
      ],
      panel: {
        label: 'GitHub',
        items: [
          {
            id: 'github.repositories',
            label: selectedRepo ? `Repository: ${selectedRepo}` : 'Repositories',
            submenu:
              repos.data && repos.data.length > 0
                ? repos.data.map((item) => ({
                    id: `github.repo.${item.fullName}`,
                    label: item.private ? `${item.fullName} (private)` : item.fullName,
                    icon: item.private ? Lock : undefined,
                    checked: selectedRepo === item.fullName,
                    onSelect: () => setSelectedRepo(item.fullName),
                  }))
                : [
                    {
                      id: 'github.repositories.empty',
                      label: linked ? 'No repositories' : 'GitHub not linked',
                      disabled: true,
                    },
                  ],
          },
          {
            id: 'github.refresh',
            label: 'Refresh',
            icon: RefreshCw,
            disabled: !linked,
            separatorBefore: true,
            onSelect: () => {
              void repos.refetch();
              void issues.refetch();
              void pullRequests.refetch();
            },
          },
        ],
      },
    },
    context: [
      {
        id: 'github.refresh',
        label: 'Refresh GitHub data',
        icon: RefreshCw,
        disabled: !linked,
        onSelect: () => {
          void repos.refetch();
          void issues.refetch();
          void pullRequests.refetch();
        },
      },
    ],
    actions: [
      {
        id: 'github.refresh',
        label: 'Refresh GitHub data',
        icon: RefreshCw,
        disabled: !linked,
        onSelect: () => {
          void repos.refetch();
          void issues.refetch();
          void pullRequests.refetch();
        },
      },
    ],
    status: viewer.data ? [{ id: 'github.viewer', label: `@${viewer.data.login}` }] : [],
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
        <div className="flex min-w-0 flex-1 flex-col">
          {!selectedRepo ? (
            <PanelEmpty
              icon={<CircleDot />}
              title="Select a repository"
              description="Pick a repository from the GitHub menu in the toolbar."
            />
          ) : (
            <Tabs
              value={tab}
              onValueChange={(value) => setTab(String(value))}
              className="flex min-h-0 flex-1 flex-col"
            >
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
