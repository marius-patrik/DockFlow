import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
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
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { PanelError } from '@/components/PanelStates';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Skeleton } from '@/components/ui/skeleton';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Textarea } from '@/components/ui/textarea';
import { toast } from '@/components/ui/toast';
import { ctxAttrs } from '@/lib/context-target';
import type { GitHubRepoTab, GitHubRoute } from '@/lib/github-route';
import {
  type GitHubTemplate,
  hasThreadFilters,
  missingRequiredFields,
  renderIssueFormBody,
} from '@/lib/github-thread-discovery';
import { useTRPC } from '@/lib/trpc';
import { ActionsTab } from './actions';
import { BranchFromIssueHost } from './branch-from-issue';
import { DiscussionsTab } from './discussions';
import { InsightsTab } from './insights';
import { PackagesTab } from './packages';
import { ProjectList } from './projects';
import { BranchesTab, CommitsTab, TagsTab } from './refs';
import { ReleasesTab } from './releases';
import { CodeSearchBox, RepoHomeSidebar } from './repo-home';
import { SecurityTab } from './security';
import { SettingsTab } from './settings';
import {
  LabelChips,
  MarkdownBody,
  relativeTime,
  StateBadge,
  selectClassName,
  splitRepo,
  UserChip,
} from './shared';
import { RepoSocialActions, TopicsEditor } from './social';
import {
  EMPTY_THREAD_FILTERS,
  TemplateFormFields,
  ThreadFilterBar,
  type ThreadFilterValue,
} from './thread-discovery';
import { WikiTab } from './wiki';

const TABS: Array<[GitHubRepoTab, string]> = [
  ['overview', 'repository.tab.overview'],
  ['files', 'repository.tab.files'],
  ['branches', 'repository.tab.branches'],
  ['commits', 'repository.tab.commits'],
  ['tags', 'repository.tab.tags'],
  ['issues', 'repository.tab.issues'],
  ['pulls', 'repository.tab.pulls'],
  ['discussions', 'repository.tab.discussions'],
  ['wiki', 'repository.tab.wiki'],
  ['actions', 'repository.tab.actions'],
  ['releases', 'repository.tab.releases'],
  ['security', 'repository.tab.security'],
  ['projects', 'repository.tab.projects'],
  ['insights', 'repository.tab.insights'],
  ['packages', 'repository.tab.packages'],
  ['settings', 'repository.tab.settings'],
];

function Loading() {
  return (
    <div className="grid gap-2 p-3">
      <Skeleton className="h-5 w-1/2" />
      <Skeleton className="h-16 w-full" />
      <Skeleton className="h-16 w-full" />
    </div>
  );
}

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
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const { owner, repo } = splitRepo(fullName);
  const base = { owner, repo };
  const [path, setPath] = useState('');
  const [ref, setRef] = useState<string | undefined>(undefined);
  const [issueState, setIssueState] = useState<'open' | 'closed' | 'all'>('open');
  const [pullState, setPullState] = useState<'open' | 'closed' | 'all'>('open');
  const [createKind, setCreateKind] = useState<'issue' | 'pull' | null>(null);
  // Toolbar/keybinding "new issue / new pull request" arrives as an event
  // from the shell integration in GitHubBrowser.
  useEffect(() => {
    const listener = (event: Event) => {
      const detail = (event as CustomEvent<{ kind: 'issue' | 'pull'; repo: string }>).detail;
      if (detail?.repo === fullName) setCreateKind(detail.kind);
    };
    window.addEventListener('dockflow:github-create', listener);
    return () => window.removeEventListener('dockflow:github-create', listener);
  }, [fullName]);
  const [issueFilters, setIssueFilters] = useState<ThreadFilterValue>(EMPTY_THREAD_FILTERS);
  const [pullFilters, setPullFilters] = useState<ThreadFilterValue>(EMPTY_THREAD_FILTERS);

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
          <span className="ml-auto">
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
            <Badge key={topic} variant="secondary" className="px-1.5 text-[10px]">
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
        <TabsList className="mx-3 mt-2 w-fit max-w-full flex-wrap justify-start">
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
            <button
              type="button"
              className="font-medium hover:underline"
              onClick={() => setPath('')}
            >
              {info.name}
            </button>
            {path
              .split('/')
              .filter(Boolean)
              .map((part, index, parts) => (
                <span
                  key={parts.slice(0, index + 1).join('/')}
                  className="flex items-center gap-1.5"
                >
                  <span className="text-muted-foreground">/</span>
                  <button
                    type="button"
                    className="hover:underline"
                    onClick={() => setPath(parts.slice(0, index + 1).join('/'))}
                  >
                    {part}
                  </button>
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
                  <button
                    key={entry.path}
                    type="button"
                    className="flex min-w-0 items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm hover:bg-accent"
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
                      <span className="ml-auto shrink-0 text-[11px] text-muted-foreground">
                        {entry.size} B
                      </span>
                    ) : null}
                  </button>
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
            <Button size="sm" className="ml-auto" onClick={() => setCreateKind('issue')}>
              <Plus className="size-3.5" /> {t('repository.newIssue')}
            </Button>
          </div>
          <ThreadFilterBar kind="issue" value={issueFilters} onApply={setIssueFilters} />
          {issuesFiltered && issueSearch.data ? (
            <p className="px-3 pt-1 text-[11px] text-muted-foreground">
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
                      `repository.detailPage.state${issueState[0].toUpperCase()}${issueState.slice(1)}`,
                    ),
                  })}
                </p>
              ) : (
                issueList.data.items.map((issue) => (
                  <button
                    key={issue.id}
                    type="button"
                    {...ctxAttrs('github-issue', {
                      repo: fullName,
                      number: String(issue.number),
                      label: `#${issue.number} ${issue.title}`,
                    })}
                    className="flex min-w-0 items-start gap-2 rounded-md px-2 py-2 text-left hover:bg-accent"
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
                  </button>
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
            <Button size="sm" className="ml-auto" onClick={() => setCreateKind('pull')}>
              <Plus className="size-3.5" /> {t('repository.newPullRequest')}
            </Button>
          </div>
          <ThreadFilterBar kind="pull" value={pullFilters} onApply={setPullFilters} />
          {pullsFiltered && pullSearch.data ? (
            <p className="px-3 pt-1 text-[11px] text-muted-foreground">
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
                      `repository.detailPage.state${pullState[0].toUpperCase()}${pullState.slice(1)}`,
                    ),
                  })}
                </p>
              ) : (
                pullList.data.items.map((pull) => (
                  <button
                    key={pull.id}
                    type="button"
                    {...ctxAttrs('github-pull', {
                      repo: fullName,
                      number: String(pull.number),
                      label: `#${pull.number} ${pull.title}`,
                    })}
                    className="flex min-w-0 items-start gap-2 rounded-md px-2 py-2 text-left hover:bg-accent"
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
                  </button>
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
        key={createKind ?? 'none'}
        kind={createKind}
        fullName={fullName}
        defaultBranch={info.defaultBranch}
        branches={(branches.data ?? []).map((branch) => branch.name)}
        onClose={() => setCreateKind(null)}
        onCreated={(route) => {
          setCreateKind(null);
          invalidateRepo();
          navigate(route);
        }}
      />
    </div>
  );
}

function CreateDialog({
  kind,
  fullName,
  defaultBranch,
  branches,
  onClose,
  onCreated,
}: {
  kind: 'issue' | 'pull' | null;
  fullName: string;
  defaultBranch: string;
  branches: string[];
  onClose: () => void;
  onCreated: (route: GitHubRoute) => void;
}) {
  const { t } = useTranslation();
  const trpc = useTRPC();
  const { owner, repo } = splitRepo(fullName);
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [head, setHead] = useState('');
  const [baseBranch, setBaseBranch] = useState(defaultBranch);
  const [draft, setDraft] = useState(false);
  const [templatePath, setTemplatePath] = useState('');
  const [formValues, setFormValues] = useState<Record<string, string | string[]>>({});
  const templates = useQuery({
    ...trpc.integrations.githubTemplates.queryOptions({
      owner,
      repo,
      kind: kind ?? 'issue',
    }),
    enabled: kind !== null,
  });
  const template: GitHubTemplate | undefined = templates.data?.templates.find(
    (entry) => entry.path === templatePath,
  );
  const blankAllowed = kind !== 'issue' || (templates.data?.config.blankIssuesEnabled ?? true);
  const chooseTemplate = (path: string) => {
    setTemplatePath(path);
    setFormValues({});
    const chosen = templates.data?.templates.find((entry) => entry.path === path);
    setTitle(chosen?.title ?? '');
    setBody(chosen && !chosen.form ? chosen.body : '');
  };
  const missing = template?.form ? missingRequiredFields(template, formValues) : [];
  const effectiveBody = template?.form ? renderIssueFormBody(template, formValues) : body;

  const createIssue = useMutation(
    trpc.integrations.githubCreateIssue.mutationOptions({
      onSuccess: (data) => {
        toast.add({ title: t('repository.detailPage.issueCreated', { number: data.number }) });
        onCreated({ kind: 'issue', repo: fullName, number: data.number });
      },
      onError: (error) =>
        toast.add({
          title: t('repository.detailPage.issueCreateFailed'),
          description: error.message,
        }),
    }),
  );
  const createPull = useMutation(
    trpc.integrations.githubCreatePullRequest.mutationOptions({
      onSuccess: (data) => {
        toast.add({ title: t('repository.detailPage.pullCreated', { number: data.number }) });
        onCreated({ kind: 'pull', repo: fullName, number: data.number });
      },
      onError: (error) =>
        toast.add({
          title: t('repository.detailPage.pullCreateFailed'),
          description: error.message,
        }),
    }),
  );
  const pending = createIssue.isPending || createPull.isPending;

  return (
    <Dialog open={kind !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>
            {kind === 'issue' ? t('repository.newIssue') : t('repository.newPullRequest')}
          </DialogTitle>
        </DialogHeader>
        <div className="grid gap-2">
          {kind === 'pull' ? (
            <div className="flex items-center gap-2 text-xs">
              <select
                aria-label={t('repository.detailPage.headBranch')}
                className={selectClassName}
                value={head}
                onChange={(event) => setHead(event.target.value)}
              >
                <option value="">{t('repository.detailPage.headBranchPlaceholder')}</option>
                {branches.map((branch) => (
                  <option key={branch} value={branch}>
                    {branch}
                  </option>
                ))}
              </select>
              <span>→</span>
              <select
                aria-label={t('repository.detailPage.baseBranch')}
                className={selectClassName}
                value={baseBranch}
                onChange={(event) => setBaseBranch(event.target.value)}
              >
                {[defaultBranch, ...branches.filter((branch) => branch !== defaultBranch)].map(
                  (branch) => (
                    <option key={branch} value={branch}>
                      {branch}
                    </option>
                  ),
                )}
              </select>
              <label className="flex items-center gap-1 text-muted-foreground">
                <input
                  type="checkbox"
                  checked={draft}
                  onChange={(event) => setDraft(event.target.checked)}
                />
                {t('repository.detailPage.draft')}
              </label>
            </div>
          ) : null}
          {templates.data && templates.data.templates.length > 0 ? (
            <div className="grid gap-1">
              <select
                aria-label={t('repository.detailPage.template')}
                className={selectClassName}
                value={templatePath}
                onChange={(event) => chooseTemplate(event.target.value)}
              >
                {blankAllowed ? (
                  <option value="">
                    {kind === 'issue'
                      ? t('repository.detailPage.blankIssue')
                      : t('repository.detailPage.blankPull')}
                  </option>
                ) : null}
                {templates.data.templates.map((entry) => (
                  <option key={entry.path} value={entry.path}>
                    {entry.name}
                    {entry.description ? ` — ${entry.description}` : ''}
                  </option>
                ))}
              </select>
              {!blankAllowed && !template ? (
                <span className="text-[11px] text-muted-foreground">
                  {t('repository.detailPage.templateRequired')}
                </span>
              ) : null}
              {templates.data.config.contactLinks.map((link) => (
                <span key={link.url} className="text-[11px] text-muted-foreground">
                  {link.name}: {link.about} ({link.url})
                </span>
              ))}
            </div>
          ) : null}
          <Input
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            placeholder={t('repository.detailPage.titlePlaceholder')}
          />
          {template?.form ? (
            <TemplateFormFields template={template} values={formValues} onChange={setFormValues} />
          ) : (
            <Textarea
              value={body}
              onChange={(event) => setBody(event.target.value)}
              placeholder={t('repository.detailPage.descriptionPlaceholder')}
              rows={6}
            />
          )}
          {missing.length > 0 ? (
            <span className="text-[11px] text-destructive">
              {t('repository.detailPage.required', { fields: missing.join(', ') })}
            </span>
          ) : null}
          {template && (template.labels.length > 0 || template.assignees.length > 0) ? (
            <span className="text-[11px] text-muted-foreground">
              {t('repository.detailPage.templateApplies')}
              {template.labels.length > 0
                ? t('repository.detailPage.templateLabels', { labels: template.labels.join(', ') })
                : ''}
              {template.assignees.length > 0
                ? t('repository.detailPage.templateAssignees', {
                    assignees: template.assignees.join(', '),
                  })
                : ''}
            </span>
          ) : null}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            {t('repository.cancel')}
          </Button>
          <Button
            disabled={
              pending ||
              !title.trim() ||
              missing.length > 0 ||
              (!blankAllowed && !template) ||
              (kind === 'pull' && !head)
            }
            onClick={() =>
              kind === 'issue'
                ? createIssue.mutate({
                    owner,
                    repo,
                    title: title.trim(),
                    body: effectiveBody,
                    labels: template?.labels ?? [],
                    assignees: template?.assignees ?? [],
                  })
                : createPull.mutate({
                    owner,
                    repo,
                    title: title.trim(),
                    body: effectiveBody,
                    head,
                    base: baseBranch,
                    draft,
                  })
            }
          >
            {pending
              ? t('repository.creating')
              : kind === 'issue'
                ? t('repository.detailPage.createIssue')
                : t('repository.detailPage.createPull')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** Create a text file or upload files (picker + drag-drop) with a commit. */
function CreateFileBar({
  fullName,
  directory,
  branch,
  onDone,
}: {
  fullName: string;
  directory: string;
  branch: string;
  onDone: () => void;
}) {
  const { t } = useTranslation();
  const trpc = useTRPC();
  const { owner, repo } = splitRepo(fullName);
  const [open, setOpen] = useState(false);
  const [name, setName] = useState('');
  const [content, setContent] = useState('');
  const [message, setMessage] = useState('');
  const fail = (error: { message: string }) =>
    toast.add({ title: t('repository.detailPage.writeFailed'), description: error.message });
  const write = useMutation(
    trpc.integrations.githubWriteFile.mutationOptions({
      onSuccess: () => {
        toast.add({ title: t('repository.detailPage.fileCreated') });
        setOpen(false);
        setName('');
        setContent('');
        onDone();
      },
      onError: fail,
    }),
  );
  const upload = useMutation(
    trpc.integrations.githubUploadFile.mutationOptions({
      onSuccess: (data) => {
        toast.add({ title: t('repository.detailPage.uploaded', { path: data.path }) });
        onDone();
      },
      onError: fail,
    }),
  );
  const uploadFiles = async (files: FileList | File[]) => {
    for (const file of [...files].slice(0, 10)) {
      const buffer = await file.arrayBuffer();
      let binary = '';
      const bytes = new Uint8Array(buffer);
      for (let index = 0; index < bytes.length; index += 8192) {
        binary += String.fromCharCode(...bytes.subarray(index, index + 8192));
      }
      upload.mutate({
        owner,
        repo,
        path: directory ? `${directory}/${file.name}` : file.name,
        contentBase64: btoa(binary),
        message: t('repository.detailPage.uploadMessage', { name: file.name }),
        branch,
      });
    }
  };
  return (
    <section
      aria-label={t('repository.detailPage.newFileAria')}
      className="flex items-center gap-1.5 px-3 pt-2"
      onDragOver={(event) => event.preventDefault()}
      onDrop={(event) => {
        event.preventDefault();
        void uploadFiles(event.dataTransfer.files);
      }}
    >
      <Button size="sm" variant="outline" className="h-7 text-xs" onClick={() => setOpen(true)}>
        <Plus className="size-3.5" /> {t('repository.detailPage.newFile')}
      </Button>
      <label className="inline-flex h-7 cursor-pointer items-center rounded-md border border-border px-2 text-xs hover:bg-accent">
        {t('repository.detailPage.uploadFiles')}
        <input
          type="file"
          multiple
          className="sr-only"
          aria-label={t('repository.detailPage.uploadFiles')}
          onChange={(event) => {
            if (event.target.files) void uploadFiles(event.target.files);
            event.target.value = '';
          }}
        />
      </label>
      <span className="text-[11px] text-muted-foreground">
        {t('repository.detailPage.dropHere')}
        {directory ? t('repository.detailPage.dropInto', { directory }) : ''}
        {t('repository.detailPage.commitsTo', { branch })}
      </span>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>
              {directory
                ? t('repository.detailPage.newFileIn', { directory })
                : t('repository.detailPage.newFile')}
            </DialogTitle>
          </DialogHeader>
          <div className="grid gap-2">
            <Input
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder="path/to/file.txt"
              aria-label={t('repository.detailPage.filePath')}
            />
            <Textarea
              value={content}
              onChange={(event) => setContent(event.target.value)}
              placeholder={t('repository.detailPage.fileContent')}
              rows={8}
              aria-label={t('repository.detailPage.fileContent')}
            />
            <Input
              value={message}
              onChange={(event) => setMessage(event.target.value)}
              placeholder={
                name
                  ? t('repository.detailPage.createNamed', { name })
                  : t('repository.detailPage.commitMessage')
              }
              aria-label={t('repository.detailPage.commitMessage')}
            />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>
              {t('repository.cancel')}
            </Button>
            <Button
              disabled={write.isPending || !name.trim()}
              onClick={() =>
                write.mutate({
                  owner,
                  repo,
                  path: directory ? `${directory}/${name.trim()}` : name.trim(),
                  content,
                  message:
                    message.trim() || t('repository.detailPage.createNamed', { name: name.trim() }),
                  branch,
                })
              }
            >
              {write.isPending
                ? t('repository.detailPage.committing')
                : t('repository.detailPage.createFile')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </section>
  );
}
