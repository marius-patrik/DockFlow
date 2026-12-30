<<<<<<<< HEAD:plugins/forge/components/github/repo-detail/repo-detail.tsx
========
/** Part 1 of 2 — split from ../repo-detail.tsx; entry re-exports all parts. */

import { PanelError } from '@dockflow/lib/components/PanelStates';
import { Badge } from '@dockflow/lib/components/ui/badge';
import { Button } from '@dockflow/lib/components/ui/button';
import { ScrollArea } from '@dockflow/lib/components/ui/scroll-area';
import { Skeleton } from '@dockflow/lib/components/ui/skeleton';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@dockflow/lib/components/ui/tabs';
import { ctxAttrs } from '@dockflow/lib/context-target';
import { nextTriageIndex } from '@dockflow/lib/panel-ux/next-triage-index';
>>>>>>>> origin/agent/strangler-database:plugins/forge/components/github/repo-detail/part-01.tsx
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { cn } from 'cn';
import {
  CircleDot,
  File,
  Folder,
  GitBranch,
  GitFork,
  GitPullRequest,
  Lock,
  Plus,
  Star,
} from 'lucide-react';
import { type KeyboardEvent, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
<<<<<<<< HEAD:plugins/forge/components/github/repo-detail/repo-detail.tsx
import { PanelError } from '@/components/panel-error';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { ctxAttrs } from '@/lib/ctx-attrs';
import type { GitHubRepoTab, GitHubRoute } from '@/lib/github-route';
import { hasThreadFilters } from '@/lib/has-thread-filters';
import { nextTriageIndex } from '@/lib/panel-ux/next-triage-index';
import { useTRPC } from '@/lib/trpc';
========
import type { GitHubRepoTab, GitHubRoute } from '../../../functions/github-route';
import { hasThreadFilters } from '../../../functions/github-thread-discovery';
import { getForgeHost } from '../../forge-host/get-forge-host';
>>>>>>>> origin/agent/strangler-database:plugins/forge/components/github/repo-detail/part-01.tsx
import { ActionsTab } from '../actions';
import { BranchFromIssueHost } from '../branch-from-issue';
import { CodeSearchBox } from '../code-search-box';
import { DiscussionsTab } from '../discussions';
import { InsightsTab } from '../insights';
import { LabelChips } from '../label-chips';
import { MarkdownBody } from '../markdown-body';
import { PackagesTab } from '../packages';
import { ProjectList } from '../projects';
import { BranchesTab, CommitsTab, TagsTab } from '../refs';
import { relativeTime } from '../relative-time';
import { ReleasesTab } from '../releases';
import { RepoHomeSidebar } from '../repo-home-sidebar';
import { RepoSocialActions } from '../repo-social-actions';
import { SecurityTab } from '../security';
import { SettingsTab } from '../settings';
import { selectClassName } from '../shared';
import { splitRepo } from '../split-repo';
import { StateBadge } from '../state-badge';
import { EMPTY_THREAD_FILTERS, type ThreadFilterValue } from '../thread-discovery';
import { ThreadFilterBar } from '../thread-filter-bar';
import { TopicsEditor } from '../topics-editor';
import { UserChip } from '../user-chip';
import { WikiTab } from '../wiki';
import { CreateDialog } from './create-dialog';
import { CreateFileBar } from './create-file-bar';
import { Loading } from './loading';
import { TABS } from './repo-detail-tabs';

/** Repository detail with in-app tabs for every slice-1 surface. */
export function RepoDetail({
  fullName,
  tab,
  navigate,
}: {
  fullName: string;
  tab: GitHubRepoTab;
  navigate: (route: GitHubRoute) => void;
}) {
  const { t } = useTranslation();
  const trpc = getForgeHost().useForgeApi();
  const queryClient = useQueryClient();
  const { owner, repo } = splitRepo(fullName);
  const base = { owner, repo };
  const [path, setPath] = useState('');
  const [ref, setRef] = useState<string | undefined>(undefined);
  const [issueState, setIssueState] = useState<'open' | 'closed' | 'all'>('open');
  const [pullState, setPullState] = useState<'open' | 'closed' | 'all'>('open');
  const [createKind, setCreateKind] = useState<'issue' | 'pull' | null>(null);
  const [createPrefill, setCreatePrefill] = useState<{ title: string; body: string } | null>(null);
  // Toolbar/keybinding "new issue / new pull request" arrives as an event
  // from the shell integration in GitHubBrowser.
  useEffect(() => {
    const listener = (event: Event) => {
      const detail = (
        event as CustomEvent<{
          kind: 'issue' | 'pull';
          repo: string;
          title?: string;
          body?: string;
        }>
      ).detail;
      if (detail?.repo === fullName) {
        setCreatePrefill(
          detail.title || detail.body
            ? { title: detail.title ?? '', body: detail.body ?? '' }
            : null,
        );
        setCreateKind(detail.kind);
      }
    };
    window.addEventListener('dockflow:github-create', listener);
    return () => window.removeEventListener('dockflow:github-create', listener);
  }, [fullName]);
  const [issueFilters, setIssueFilters] = useState<ThreadFilterValue>(EMPTY_THREAD_FILTERS);
  const [pullFilters, setPullFilters] = useState<ThreadFilterValue>(EMPTY_THREAD_FILTERS);
  const [issueFocus, setIssueFocus] = useState(0);
  const [pullFocus, setPullFocus] = useState(0);
  // Triage keys (j/k, arrows, Home/End) move row focus; Enter opens
  // the focused row natively. Roving tabindex keeps one Tab stop.
  const triageKeyDown =
    (count: number, setFocus: (index: number) => void) =>
    (event: KeyboardEvent<HTMLButtonElement>) => {
      const row = (event.target as HTMLElement).closest<HTMLElement>('[data-triage-row]');
      if (!row) return;
      const next = nextTriageIndex(Number(row.dataset.triageRow ?? 0), count, event.key);
      if (next === null) return;
      event.preventDefault();
      setFocus(next);
      event.currentTarget.querySelectorAll<HTMLElement>('[data-triage-row]')[next]?.focus();
    };

  const detail = useQuery(trpc.integrations.githubRepo.queryOptions(base));
  const contents = useQuery({
    ...trpc.integrations.githubRepoContents.queryOptions({ ...base, path, ref }),
    enabled: tab === 'files',
  });
  const branches = useQuery({
    ...trpc.integrations.githubBranches.queryOptions(base),
    enabled: tab === 'branches' || createKind === 'pull',
  });
  const issueSearchInput = {
    ...base,
    kind: 'issue' as const,
    state: issueState,
    query: issueFilters.query || undefined,
    label: issueFilters.label || undefined,
    author: issueFilters.author || undefined,
    assignee: issueFilters.assignee || undefined,
    mentioned: issueFilters.mentioned || undefined,
    milestone: issueFilters.milestone || undefined,
  };
  const pullSearchInput = {
    ...base,
    kind: 'pull' as const,
    state: pullState,
    query: pullFilters.query || undefined,
    label: pullFilters.label || undefined,
    author: pullFilters.author || undefined,
    assignee: pullFilters.assignee || undefined,
    reviewer: pullFilters.reviewer || undefined,
    milestone: pullFilters.milestone || undefined,
    draft: pullFilters.draft === '' ? undefined : pullFilters.draft === 'true',
  };
  const issuesFiltered = hasThreadFilters(issueSearchInput);
  const pullsFiltered = hasThreadFilters(pullSearchInput);
  const issues = useQuery({
    ...trpc.integrations.githubIssues.queryOptions({ ...base, state: issueState }),
    enabled: tab === 'issues' && !issuesFiltered,
  });
  const issueSearch = useQuery({
    ...trpc.integrations.githubThreadSearch.queryOptions(issueSearchInput),
    enabled: tab === 'issues' && issuesFiltered,
  });
  const pulls = useQuery({
    ...trpc.integrations.githubPullRequests.queryOptions({ ...base, state: pullState }),
    enabled: tab === 'pulls' && !pullsFiltered,
  });
  const pullSearch = useQuery({
    ...trpc.integrations.githubThreadSearch.queryOptions(pullSearchInput),
    enabled: tab === 'pulls' && pullsFiltered,
  });
  const issueList = issuesFiltered ? issueSearch : issues;
  const pullList = pullsFiltered ? pullSearch : pulls;

  const invalidateRepo = () => void queryClient.invalidateQueries(trpc.integrations.pathFilter());

  if (detail.isPending) return <Loading />;
  if (detail.isError)
    return <PanelError title={t('repository.couldNotLoadRepository')} error={detail.error} />;
  const info = detail.data;

  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col">
      <div className="grid gap-1 px-3 pt-3">
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          <h2 className="min-w-0 truncate text-base font-semibold">{info.fullName}</h2>
          {info.private ? (
            <Badge variant="outline">
              <Lock className="size-3" /> {t('repository.privateBadge')}
            </Badge>
          ) : (
            <Badge variant="outline">{t('repository.publicBadge')}</Badge>
          )}
          {info.fork ? <Badge variant="secondary">{t('repository.forkBadge')}</Badge> : null}
          {info.archived ? (
            <Badge variant="secondary">{t('repository.archivedBadge')}</Badge>
          ) : null}
          <span className="ms-auto">
            <RepoSocialActions fullName={fullName} navigate={navigate} />
          </span>
          <span className="flex items-center gap-3 text-xs text-muted-foreground">
            <span className="inline-flex items-center gap-1">
              <Star className="size-3.5" /> {info.stars}
            </span>
            <span className="inline-flex items-center gap-1">
              <GitFork className="size-3.5" /> {info.forks}
            </span>
            <span className="inline-flex items-center gap-1">
              <CircleDot className="size-3.5" /> {info.openIssues}
            </span>
          </span>
        </div>
        {info.description ? (
          <p className="text-sm text-muted-foreground">{info.description}</p>
        ) : null}
        <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
          {info.language ? <span>{info.language}</span> : null}
          {info.license ? <span>{info.license}</span> : null}
          <span className="inline-flex items-center gap-1">
            <GitBranch className="size-3.5" /> {info.defaultBranch}
          </span>
          <span>{t('repository.pushed', { time: relativeTime(info.pushedAt) })}</span>
          {info.homepage ? <span className="truncate">{info.homepage}</span> : null}
          {info.topics.map((topic) => (
            <Badge key={topic} variant="secondary" className="px-1.5 text-mini">
              {topic}
            </Badge>
          ))}
          <TopicsEditor fullName={fullName} topics={info.topics} />
        </div>
      </div>

      <Tabs
        value={tab}
        onValueChange={(value) =>
          navigate({ kind: 'repo', repo: fullName, tab: value as GitHubRepoTab })
        }
        className="flex min-h-0 min-w-0 flex-1 flex-col"
      >
        <TabsList className="mx-3 mt-2 w-fit max-w-full flex-wrap justify-start gap-1 [&_[data-slot=tabs-trigger]]:flex-none [&_[data-slot=tabs-trigger]]:px-2.5">
          {TABS.map(([value, labelKey]) => (
            <TabsTrigger key={value} value={value}>
              {t(labelKey)}
            </TabsTrigger>
          ))}
        </TabsList>

        <TabsContent value="overview" className="min-h-0 flex-1">
          <div className="flex h-full min-h-0 min-w-0">
            <ScrollArea className="h-full min-w-0 flex-1">
              <div className="px-3 py-3">
                {info.readme ? (
                  <MarkdownBody text={info.readme} />
                ) : (
                  <p className="text-sm text-muted-foreground">{t('repository.noReadme')}</p>
                )}
              </div>
            </ScrollArea>
            <ScrollArea className="h-full shrink-0 max-lg:hidden">
              <RepoHomeSidebar
                fullName={fullName}
                defaultBranch={info.defaultBranch}
                description={info.description}
                homepage={info.homepage}
                topics={info.topics}
                navigate={navigate}
              />
            </ScrollArea>
          </div>
        </TabsContent>

        <TabsContent value="files" className="flex min-h-0 flex-1 flex-col">
          <CodeSearchBox fullName={fullName} navigate={navigate} />
          <CreateFileBar
            fullName={fullName}
            directory={path}
            branch={ref ?? info.defaultBranch}
            onDone={() => invalidateRepo()}
          />
          <div className="flex items-center gap-1.5 px-3 pt-2 text-xs">
            <GitBranch className="size-3.5 text-muted-foreground" />
            <span className="text-muted-foreground">{ref ?? info.defaultBranch}</span>
            <Button
              variant="plain"
              size="none"
              type="button"
              className="font-medium hover:underline"
              onClick={() => setPath('')}
            >
              {info.name}
            </Button>
            {path
              .split('/')
              .filter(Boolean)
              .map((part, index, parts) => (
                <span
                  key={parts.slice(0, index + 1).join('/')}
                  className="flex items-center gap-1.5"
                >
                  <span className="text-muted-foreground">/</span>
                  <Button
                    variant="plain"
                    size="none"
                    type="button"
                    className="hover:underline"
                    onClick={() => setPath(parts.slice(0, index + 1).join('/'))}
                  >
                    {part}
                  </Button>
                </span>
              ))}
          </div>
          <ScrollArea className="min-h-0 min-w-0 flex-1">
            <div className="grid gap-0.5 p-2">
              {contents.isPending ? (
                <Loading />
              ) : contents.isError ? (
                <PanelError title={t('repository.couldNotLoadFiles')} error={contents.error} />
              ) : contents.data.kind === 'directory' ? (
                contents.data.entries.map((entry) => (
                  <Button
                    variant="ghost"
                    size="default"
                    key={entry.path}
                    type="button"
                    className="flex min-w-0 items-center gap-2 rounded-md px-2 py-1.5 text-start text-sm hover:bg-accent"
                    onClick={() =>
                      entry.type === 'dir'
                        ? setPath(entry.path)
                        : navigate({
                            kind: 'file',
                            repo: fullName,
                            path: entry.path,
                            ref: ref ?? info.defaultBranch,
                          })
                    }
                  >
                    {entry.type === 'dir' ? (
                      <Folder className="size-4 shrink-0 text-info" />
                    ) : (
                      <File className="size-4 shrink-0 text-muted-foreground" />
                    )}
                    <span className="min-w-0 truncate">{entry.name}</span>
                    {entry.type !== 'dir' ? (
                      <span className="ms-auto shrink-0 text-caption text-muted-foreground">
                        {entry.size} B
                      </span>
                    ) : null}
                  </Button>
                ))
              ) : (
                <p className="px-2 text-sm text-muted-foreground">
                  {t('repository.detailPage.fileOpened')}
                </p>
              )}
            </div>
          </ScrollArea>
        </TabsContent>

        <TabsContent value="branches" className="min-h-0 flex-1">
          <BranchesTab
            fullName={fullName}
            defaultBranch={info.defaultBranch}
            onOpenFiles={(branch) => {
              setRef(branch);
              setPath('');
              navigate({ kind: 'repo', repo: fullName, tab: 'files' });
            }}
          />
        </TabsContent>

        <TabsContent value="commits" className="min-h-0 flex-1">
          <CommitsTab
            fullName={fullName}
            refName={ref}
            defaultBranch={info.defaultBranch}
            navigate={navigate}
          />
        </TabsContent>

        <TabsContent value="tags" className="min-h-0 flex-1">
          <TagsTab fullName={fullName} />
        </TabsContent>

        <TabsContent value="issues" className="min-h-0 flex-1">
          <div className="flex items-center gap-2 px-3 pt-2">
            <select
              aria-label={t('repository.detailPage.issueState')}
              className={selectClassName}
              value={issueState}
              onChange={(event) => setIssueState(event.target.value as typeof issueState)}
            >
              <option value="open">{t('repository.detailPage.stateOpen')}</option>
              <option value="closed">{t('repository.detailPage.stateClosed')}</option>
              <option value="all">{t('repository.detailPage.stateAll')}</option>
            </select>
            <Button
              size="sm"
              className="ms-auto"
              onClick={() => {
                setCreatePrefill(null);
                setCreateKind('issue');
              }}
            >
              <Plus className="size-3.5" /> {t('repository.newIssue')}
            </Button>
          </div>
          <ThreadFilterBar kind="issue" value={issueFilters} onApply={setIssueFilters} />
          <p className="px-3 pt-1 text-caption text-muted-foreground">
            {t('repository.filterBar.triageHint')}
          </p>
          {issuesFiltered && issueSearch.data ? (
            <p className="px-3 pt-1 text-caption text-muted-foreground">
              {t('repository.detailPage.matching', {
                count: issueSearch.data.totalCount,
                query: issueSearch.data.query,
              })}
            </p>
          ) : null}
          <ScrollArea className="min-h-0 min-w-0 flex-1">
            <div className="grid gap-0.5 p-2">
              {issueList.isPending ? (
                <Loading />
              ) : issueList.isError ? (
                <PanelError
                  title={t('repository.detailPage.issuesFailed')}
                  error={issueList.error}
                />
              ) : issueList.data.items.length === 0 ? (
                <p className="px-2 py-2 text-sm text-muted-foreground">
                  {t('repository.detailPage.noIssues', {
                    state: t(
                      `repository.detailPage.state${issueState.charAt(0).toUpperCase()}${issueState.slice(1)}`,
                    ),
                  })}
                </p>
              ) : (
                issueList.data.items.map((issue, index) => (
                  <Button
                    variant="secondary"
                    size="default"
                    key={issue.id}
                    type="button"
                    {...ctxAttrs('github-issue', {
                      repo: fullName,
                      number: String(issue.number),
                      label: `#${issue.number} ${issue.title}`,
                    })}
                    data-triage-row={index}
                    tabIndex={
                      index === Math.min(issueFocus, issueList.data.items.length - 1) ? 0 : -1
                    }
                    onFocus={() => setIssueFocus(index)}
                    onKeyDown={triageKeyDown(issueList.data.items.length, setIssueFocus)}
                    className="flex min-w-0 items-start gap-2 rounded-md px-2 py-2 text-start hover:bg-accent focus-visible:bg-accent focus-visible:outline-none"
                    onClick={() =>
                      navigate({ kind: 'issue', repo: fullName, number: issue.number })
                    }
                  >
                    <CircleDot
                      className={cn(
                        'mt-0.5 size-4 shrink-0',
                        issue.state === 'open' ? 'text-success' : 'text-destructive',
                      )}
                    />
                    <span className="min-w-0 flex-1">
                      <span className="flex flex-wrap items-center gap-2">
                        <span className="min-w-0 truncate text-sm font-medium">{issue.title}</span>
                        <LabelChips labels={issue.labels} />
                      </span>
                      <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
                        #{issue.number} · <UserChip user={issue.author} /> ·{' '}
                        {relativeTime(issue.updatedAt)} · {issue.comments} comments
                      </span>
                    </span>
                    <StateBadge state={issue.state} />
                  </Button>
                ))
              )}
            </div>
          </ScrollArea>
        </TabsContent>

        <TabsContent value="pulls" className="min-h-0 flex-1">
          <div className="flex items-center gap-2 px-3 pt-2">
            <select
              aria-label={t('repository.detailPage.pullState')}
              className={selectClassName}
              value={pullState}
              onChange={(event) => setPullState(event.target.value as typeof pullState)}
            >
              <option value="open">{t('repository.detailPage.stateOpen')}</option>
              <option value="closed">{t('repository.detailPage.stateClosed')}</option>
              <option value="all">{t('repository.detailPage.stateAll')}</option>
            </select>
            <Button
              size="sm"
              className="ms-auto"
              onClick={() => {
                setCreatePrefill(null);
                setCreateKind('pull');
              }}
            >
              <Plus className="size-3.5" /> {t('repository.newPullRequest')}
            </Button>
          </div>
          <ThreadFilterBar kind="pull" value={pullFilters} onApply={setPullFilters} />
          <p className="px-3 pt-1 text-caption text-muted-foreground">
            {t('repository.filterBar.triageHint')}
          </p>
          {pullsFiltered && pullSearch.data ? (
            <p className="px-3 pt-1 text-caption text-muted-foreground">
              {t('repository.detailPage.matching', {
                count: pullSearch.data.totalCount,
                query: pullSearch.data.query,
              })}
            </p>
          ) : null}
          <ScrollArea className="min-h-0 min-w-0 flex-1">
            <div className="grid gap-0.5 p-2">
              {pullList.isPending ? (
                <Loading />
              ) : pullList.isError ? (
                <PanelError title={t('repository.detailPage.pullsFailed')} error={pullList.error} />
              ) : pullList.data.items.length === 0 ? (
                <p className="px-2 py-2 text-sm text-muted-foreground">
                  {t('repository.detailPage.noPulls', {
                    state: t(
                      `repository.detailPage.state${pullState.charAt(0).toUpperCase()}${pullState.slice(1)}`,
                    ),
                  })}
                </p>
              ) : (
                pullList.data.items.map((pull, index) => (
                  <Button
                    variant="secondary"
                    size="default"
                    key={pull.id}
                    type="button"
                    {...ctxAttrs('github-pull', {
                      repo: fullName,
                      number: String(pull.number),
                      label: `#${pull.number} ${pull.title}`,
                    })}
                    data-triage-row={index}
                    tabIndex={
                      index === Math.min(pullFocus, pullList.data.items.length - 1) ? 0 : -1
                    }
                    onFocus={() => setPullFocus(index)}
                    onKeyDown={triageKeyDown(pullList.data.items.length, setPullFocus)}
                    className="flex min-w-0 items-start gap-2 rounded-md px-2 py-2 text-start hover:bg-accent focus-visible:bg-accent focus-visible:outline-none"
                    onClick={() => navigate({ kind: 'pull', repo: fullName, number: pull.number })}
                  >
                    <GitPullRequest
                      className={cn(
                        'mt-0.5 size-4 shrink-0',
                        'mergedAt' in pull && pull.mergedAt
                          ? 'text-(--terminal-magenta)'
                          : pull.state === 'open'
                            ? 'text-success'
                            : 'text-destructive',
                      )}
                    />
                    <span className="min-w-0 flex-1">
                      <span className="flex flex-wrap items-center gap-2">
                        <span className="min-w-0 truncate text-sm font-medium">{pull.title}</span>
                        <LabelChips labels={pull.labels} />
                      </span>
                      <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
                        #{pull.number} · <UserChip user={pull.author} />
                        {'headRef' in pull ? ` · ${pull.headRef} → ${pull.baseRef}` : ''} ·{' '}
                        {relativeTime(pull.updatedAt)} · {'comments' in pull ? pull.comments : 0}{' '}
                        comments
                      </span>
                    </span>
                    <StateBadge
                      state={'mergedAt' in pull && pull.mergedAt ? 'merged' : pull.state}
                      draft={pull.draft}
                    />
                  </Button>
                ))
              )}
            </div>
          </ScrollArea>
        </TabsContent>

        <TabsContent value="discussions" className="flex min-h-0 flex-1 flex-col">
          <DiscussionsTab fullName={fullName} navigate={navigate} />
        </TabsContent>

        <TabsContent value="wiki" className="flex min-h-0 flex-1 flex-col">
          <WikiTab fullName={fullName} />
        </TabsContent>

        <TabsContent value="actions" className="flex min-h-0 flex-1 flex-col">
          <ActionsTab fullName={fullName} defaultBranch={info.defaultBranch} />
        </TabsContent>

        <TabsContent value="releases" className="flex min-h-0 flex-1 flex-col">
          <ReleasesTab fullName={fullName} />
        </TabsContent>

        <TabsContent value="security" className="flex min-h-0 flex-1 flex-col">
          <SecurityTab fullName={fullName} />
        </TabsContent>

        <TabsContent value="projects" className="flex min-h-0 flex-1 flex-col">
          <ProjectList scope="repo" owner={owner} repo={repo} navigate={navigate} />
        </TabsContent>

        <TabsContent value="insights" className="flex min-h-0 flex-1 flex-col">
          <InsightsTab fullName={fullName} />
        </TabsContent>

        <TabsContent value="packages" className="flex min-h-0 flex-1 flex-col">
          <PackagesTab fullName={fullName} />
        </TabsContent>

        <TabsContent value="settings" className="flex min-h-0 flex-1 flex-col">
          <SettingsTab fullName={fullName} />
        </TabsContent>
      </Tabs>

      <BranchFromIssueHost defaultBranch={info.defaultBranch} />
      <CreateDialog
        key={`${createKind ?? 'none'}:${createPrefill?.title ?? ''}`}
        kind={createKind}
        prefill={createPrefill}
        fullName={fullName}
        defaultBranch={info.defaultBranch}
        branches={(branches.data ?? []).map((branch) => branch.name)}
        onClose={() => {
          setCreateKind(null);
          setCreatePrefill(null);
        }}
        onCreated={(route) => {
          setCreateKind(null);
          setCreatePrefill(null);
          invalidateRepo();
          navigate(route);
        }}
      />
    </div>
  );
}
