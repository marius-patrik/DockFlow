import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Github,
  GitPullRequest as GitPullRequestAnimated,
  Lock,
  Lock as LockAnimated,
  RefreshCw,
} from '@/components/AnimatedIcon';
import { GitHubBrowser, type GitHubTab } from '@/components/GitHubBrowser';
import { useSession } from '@/lib/auth-client';
import { fireAndForget } from '@/lib/caught-error/fire-and-forget';
import { extractGitHubRouteFromText } from '@/lib/extract-git-hub-route-from-text';
import { useTRPC } from '@/lib/trpc';
import { useOmnibarContribution } from '@/lib/use-omnibar-contribution';
import { useToolbarContributions } from '@/lib/use-toolbar-contributions';

export function GitHubPanel() {
  const { t } = useTranslation();
  const trpc = useTRPC();
  const { data: session } = useSession();
  const [selectedRepo, setSelectedRepo] = useState<string | null>(null);
  const [tab, setTab] = useState<GitHubTab>('overview');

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

  // Omnibar: repository + loaded issue/PR search; everything routes
  // in-app via the dockflow:github-route event, never externally.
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
            const repoSuggestions = (repos.data?.items ?? [])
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
            const issueSuggestions = (issues.data?.items ?? [])
              .filter((issue) => matches(issue.title) || matches(`#${issue.number}`))
              .slice(0, 5)
              .map((issue) => ({
                id: `github-issue:${issue.id}`,
                label: issue.title,
                description: `#${issue.number} · ${issue.author} · ${selectedRepo ?? ''}`,
                icon: Github,
                group: 'Issues',
                onSelect: () =>
                  window.dispatchEvent(
                    new CustomEvent('dockflow:github-route', {
                      detail: { kind: 'issue', repo: selectedRepo, number: issue.number },
                    }),
                  ),
              }));
            const prSuggestions = (pullRequests.data?.items ?? [])
              .filter((pr) => matches(pr.title) || matches(`#${pr.number}`))
              .slice(0, 5)
              .map((pr) => ({
                id: `github-pr:${pr.id}`,
                label: pr.title,
                description: `#${pr.number} · ${pr.author} · ${selectedRepo ?? ''}`,
                icon: GitPullRequestAnimated,
                group: 'Pull requests',
                onSelect: () =>
                  window.dispatchEvent(
                    new CustomEvent('dockflow:github-route', {
                      detail: { kind: 'pull', repo: selectedRepo, number: pr.number },
                    }),
                  ),
              }));
            return [...repoSuggestions, ...issueSuggestions, ...prSuggestions];
          },
          onSubmit: (value) => {
            // A pasted connected-host URL deep-links in-app.
            const deepLink = extractGitHubRouteFromText(value, githubAuth.data?.hostname);
            if (deepLink) {
              window.dispatchEvent(new CustomEvent('dockflow:github-route', { detail: deepLink }));
              return;
            }
            const needle = value.trim().toLowerCase();
            const repo = (repos.data?.items ?? []).find((item) =>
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
          label: 'Repository view',
          submenu: [
            ...(
              [
                ['overview', 'Overview'],
                ['files', 'Files'],
                ['branches', 'Branches'],
                ['commits', 'Commits'],
                ['issues', 'Issues'],
                ['pulls', 'Pull requests'],
                ['actions', 'Actions'],
                ['releases', 'Releases'],
                ['insights', 'Insights'],
                ['packages', 'Packages'],
              ] as Array<[GitHubTab, string]>
            ).map(([value, label]) => ({
              id: `github.view.${value}`,
              label,
              checked: tab === value,
              onSelect: () => setTab(value),
            })),
          ],
        },
      ],
      panel: {
        label: 'Repository',
        items: [
          {
            id: 'github.repositories',
            label: selectedRepo ? `Repository: ${selectedRepo}` : 'Repositories',
            submenu:
              repos.data && repos.data.items.length > 0
                ? repos.data.items.map((item) => ({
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
              fireAndForget('refetch repos', repos.refetch());
              fireAndForget('refetch issues', issues.refetch());
              fireAndForget('refetch pull requests', pullRequests.refetch());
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
          fireAndForget('refetch repos', repos.refetch());
          fireAndForget('refetch issues', issues.refetch());
          fireAndForget('refetch pull requests', pullRequests.refetch());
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
          fireAndForget('refetch repos', repos.refetch());
          fireAndForget('refetch issues', issues.refetch());
          fireAndForget('refetch pull requests', pullRequests.refetch());
        },
      },
    ],
    status: viewer.data ? [{ id: 'github.viewer', label: `@${viewer.data.login}` }] : [],
  });

  // Unified GitHub browser (comfortable density); the sidebar view is
  // the same component compact. Toolbar/omnibar stay with this wrapper
  // and drive the same selectedRepo/tab state.
  return (
    <div className="flex h-full flex-col bg-background">
      <GitHubBrowser
        density="comfortable"
        selectedRepo={selectedRepo}
        onSelectRepo={setSelectedRepo}
        tab={tab}
        onTabChange={setTab}
      />
    </div>
  );
}
