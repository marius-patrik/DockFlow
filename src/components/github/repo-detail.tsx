import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { cn } from 'cn';
import {
  CheckCircle2,
  CircleDot,
  File,
  Folder,
  GitBranch,
  GitCommitHorizontal,
  GitFork,
  GitPullRequest,
  LoaderCircle,
  Lock,
  Package,
  PlayCircle,
  Plus,
  Star,
  Tag,
  XCircle,
} from 'lucide-react';
import { useState } from 'react';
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
import { useTRPC } from '@/lib/trpc';
import { DiscussionsTab } from './discussions';
import { SecurityTab } from './security';
import {
  LabelChips,
  MarkdownBody,
  relativeTime,
  StateBadge,
  selectClassName,
  splitRepo,
  UserChip,
} from './shared';

const TABS: Array<[GitHubRepoTab, string]> = [
  ['overview', 'Overview'],
  ['files', 'Files'],
  ['branches', 'Branches'],
  ['commits', 'Commits'],
  ['issues', 'Issues'],
  ['pulls', 'Pull requests'],
  ['discussions', 'Discussions'],
  ['actions', 'Actions'],
  ['releases', 'Releases'],
  ['security', 'Security'],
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

function RunIcon({ status, conclusion }: { status: string | null; conclusion: string | null }) {
  if (status !== 'completed')
    return <LoaderCircle className="size-4 animate-spin text-amber-500" />;
  if (conclusion === 'success') return <CheckCircle2 className="size-4 text-green-500" />;
  if (conclusion === 'failure' || conclusion === 'timed_out')
    return <XCircle className="size-4 text-red-500" />;
  return <PlayCircle className="size-4 text-muted-foreground" />;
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
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const { owner, repo } = splitRepo(fullName);
  const base = { owner, repo };
  const [path, setPath] = useState('');
  const [ref, setRef] = useState<string | undefined>(undefined);
  const [issueState, setIssueState] = useState<'open' | 'closed' | 'all'>('open');
  const [pullState, setPullState] = useState<'open' | 'closed' | 'all'>('open');
  const [createKind, setCreateKind] = useState<'issue' | 'pull' | null>(null);
  const [runId, setRunId] = useState<number | null>(null);

  const detail = useQuery(trpc.integrations.githubRepo.queryOptions(base));
  const contents = useQuery({
    ...trpc.integrations.githubRepoContents.queryOptions({ ...base, path, ref }),
    enabled: tab === 'files',
  });
  const branches = useQuery({
    ...trpc.integrations.githubBranches.queryOptions(base),
    enabled: tab === 'branches' || createKind === 'pull',
  });
  const commits = useQuery({
    ...trpc.integrations.githubCommits.queryOptions({ ...base, ref }),
    enabled: tab === 'commits',
  });
  const issues = useQuery({
    ...trpc.integrations.githubIssues.queryOptions({ ...base, state: issueState }),
    enabled: tab === 'issues',
  });
  const pulls = useQuery({
    ...trpc.integrations.githubPullRequests.queryOptions({ ...base, state: pullState }),
    enabled: tab === 'pulls',
  });
  const runs = useQuery({
    ...trpc.integrations.githubActionRuns.queryOptions(base),
    enabled: tab === 'actions',
  });
  const run = useQuery({
    ...trpc.integrations.githubActionRun.queryOptions({ ...base, runId: runId ?? 0 }),
    enabled: tab === 'actions' && runId !== null,
  });
  const releases = useQuery({
    ...trpc.integrations.githubReleases.queryOptions(base),
    enabled: tab === 'releases',
  });

  const invalidateRepo = () => void queryClient.invalidateQueries(trpc.integrations.pathFilter());

  if (detail.isPending) return <Loading />;
  if (detail.isError) return <PanelError title="Could not load repository" error={detail.error} />;
  const info = detail.data;

  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col">
      <div className="grid gap-1 px-3 pt-3">
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          <h2 className="min-w-0 truncate text-base font-semibold">{info.fullName}</h2>
          {info.private ? (
            <Badge variant="outline">
              <Lock className="size-3" /> private
            </Badge>
          ) : (
            <Badge variant="outline">public</Badge>
          )}
          {info.fork ? <Badge variant="secondary">fork</Badge> : null}
          {info.archived ? <Badge variant="secondary">archived</Badge> : null}
          <span className="ml-auto flex items-center gap-3 text-xs text-muted-foreground">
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
          <span>pushed {relativeTime(info.pushedAt)}</span>
          {info.homepage ? <span className="truncate">{info.homepage}</span> : null}
          {info.topics.map((topic) => (
            <Badge key={topic} variant="secondary" className="px-1.5 text-[10px]">
              {topic}
            </Badge>
          ))}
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
          {TABS.map(([value, label]) => (
            <TabsTrigger key={value} value={value}>
              {label}
            </TabsTrigger>
          ))}
        </TabsList>

        <TabsContent value="overview" className="min-h-0 flex-1">
          <ScrollArea className="h-full min-w-0">
            <div className="px-3 py-3">
              {info.readme ? (
                <MarkdownBody text={info.readme} />
              ) : (
                <p className="text-sm text-muted-foreground">No README in this repository.</p>
              )}
            </div>
          </ScrollArea>
        </TabsContent>

        <TabsContent value="files" className="min-h-0 flex-1">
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
                <PanelError title="Could not load files" error={contents.error} />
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
                      <Folder className="size-4 shrink-0 text-sky-400" />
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
                <p className="px-2 text-sm text-muted-foreground">File opened in file view.</p>
              )}
            </div>
          </ScrollArea>
        </TabsContent>

        <TabsContent value="branches" className="min-h-0 flex-1">
          <ScrollArea className="h-full min-w-0">
            <div className="grid gap-0.5 p-2">
              {branches.isPending ? (
                <Loading />
              ) : branches.isError ? (
                <PanelError title="Could not load branches" error={branches.error} />
              ) : (
                branches.data.map((branch) => (
                  <button
                    key={branch.name}
                    type="button"
                    className="flex min-w-0 items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm hover:bg-accent"
                    onClick={() => {
                      setRef(branch.name);
                      setPath('');
                      navigate({ kind: 'repo', repo: fullName, tab: 'files' });
                    }}
                  >
                    <GitBranch className="size-4 shrink-0 text-muted-foreground" />
                    <span className="min-w-0 truncate font-medium">{branch.name}</span>
                    {branch.name === info.defaultBranch ? (
                      <Badge variant="secondary">default</Badge>
                    ) : null}
                    {branch.protected ? <Badge variant="outline">protected</Badge> : null}
                    <span className="ml-auto shrink-0 font-mono text-[11px] text-muted-foreground">
                      {branch.sha.slice(0, 7)}
                    </span>
                  </button>
                ))
              )}
            </div>
          </ScrollArea>
        </TabsContent>

        <TabsContent value="commits" className="min-h-0 flex-1">
          <ScrollArea className="h-full min-w-0">
            <div className="grid gap-0.5 p-2">
              {commits.isPending ? (
                <Loading />
              ) : commits.isError ? (
                <PanelError title="Could not load commits" error={commits.error} />
              ) : (
                commits.data.items.map((commit) => (
                  <div
                    key={commit.sha}
                    className="flex min-w-0 items-start gap-2 rounded-md px-2 py-1.5 text-sm"
                  >
                    <GitCommitHorizontal className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-medium">
                        {commit.message.split('\n')[0]}
                      </span>
                      <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
                        <UserChip user={commit.author} />
                        <span>{relativeTime(commit.date)}</span>
                        {commit.verified ? <Badge variant="outline">verified</Badge> : null}
                      </span>
                    </span>
                    <span className="shrink-0 font-mono text-[11px] text-muted-foreground">
                      {commit.sha.slice(0, 7)}
                    </span>
                  </div>
                ))
              )}
            </div>
          </ScrollArea>
        </TabsContent>

        <TabsContent value="issues" className="min-h-0 flex-1">
          <div className="flex items-center gap-2 px-3 pt-2">
            <select
              aria-label="Issue state"
              className={selectClassName}
              value={issueState}
              onChange={(event) => setIssueState(event.target.value as typeof issueState)}
            >
              <option value="open">Open</option>
              <option value="closed">Closed</option>
              <option value="all">All</option>
            </select>
            <Button size="sm" className="ml-auto" onClick={() => setCreateKind('issue')}>
              <Plus className="size-3.5" /> New issue
            </Button>
          </div>
          <ScrollArea className="min-h-0 min-w-0 flex-1">
            <div className="grid gap-0.5 p-2">
              {issues.isPending ? (
                <Loading />
              ) : issues.isError ? (
                <PanelError title="Could not load issues" error={issues.error} />
              ) : issues.data.items.length === 0 ? (
                <p className="px-2 py-2 text-sm text-muted-foreground">No {issueState} issues.</p>
              ) : (
                issues.data.items.map((issue) => (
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
                        issue.state === 'open' ? 'text-green-500' : 'text-red-500',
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
              aria-label="Pull request state"
              className={selectClassName}
              value={pullState}
              onChange={(event) => setPullState(event.target.value as typeof pullState)}
            >
              <option value="open">Open</option>
              <option value="closed">Closed</option>
              <option value="all">All</option>
            </select>
            <Button size="sm" className="ml-auto" onClick={() => setCreateKind('pull')}>
              <Plus className="size-3.5" /> New pull request
            </Button>
          </div>
          <ScrollArea className="min-h-0 min-w-0 flex-1">
            <div className="grid gap-0.5 p-2">
              {pulls.isPending ? (
                <Loading />
              ) : pulls.isError ? (
                <PanelError title="Could not load pull requests" error={pulls.error} />
              ) : pulls.data.items.length === 0 ? (
                <p className="px-2 py-2 text-sm text-muted-foreground">
                  No {pullState} pull requests.
                </p>
              ) : (
                pulls.data.items.map((pull) => (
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
                        pull.mergedAt
                          ? 'text-purple-400'
                          : pull.state === 'open'
                            ? 'text-green-500'
                            : 'text-red-500',
                      )}
                    />
                    <span className="min-w-0 flex-1">
                      <span className="flex flex-wrap items-center gap-2">
                        <span className="min-w-0 truncate text-sm font-medium">{pull.title}</span>
                        <LabelChips labels={pull.labels} />
                      </span>
                      <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
                        #{pull.number} · <UserChip user={pull.author} /> · {pull.headRef} →{' '}
                        {pull.baseRef} · {relativeTime(pull.updatedAt)}
                      </span>
                    </span>
                    <StateBadge state={pull.mergedAt ? 'merged' : pull.state} draft={pull.draft} />
                  </button>
                ))
              )}
            </div>
          </ScrollArea>
        </TabsContent>

        <TabsContent value="discussions" className="flex min-h-0 flex-1 flex-col">
          <DiscussionsTab fullName={fullName} navigate={navigate} />
        </TabsContent>

        <TabsContent value="actions" className="min-h-0 flex-1">
          <ScrollArea className="h-full min-w-0">
            <div className="grid gap-0.5 p-2">
              {runs.isPending ? (
                <Loading />
              ) : runs.isError ? (
                <PanelError title="Could not load workflow runs" error={runs.error} />
              ) : runs.data.items.length === 0 ? (
                <p className="px-2 py-2 text-sm text-muted-foreground">No workflow runs.</p>
              ) : (
                runs.data.items.map((item) => (
                  <div key={item.id} className="min-w-0">
                    <button
                      type="button"
                      className="flex w-full min-w-0 items-start gap-2 rounded-md px-2 py-2 text-left hover:bg-accent"
                      onClick={() => setRunId(runId === item.id ? null : item.id)}
                    >
                      <span className="mt-0.5 shrink-0">
                        <RunIcon status={item.status} conclusion={item.conclusion} />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-medium">
                          {item.name} #{item.runNumber}
                        </span>
                        <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
                          {item.displayTitle} · {item.branch} · {item.event} ·{' '}
                          <UserChip user={item.actor} /> · {relativeTime(item.createdAt)}
                        </span>
                      </span>
                      <Badge variant="outline">{item.conclusion ?? item.status}</Badge>
                    </button>
                    {runId === item.id ? (
                      <div className="ml-8 grid gap-1 border-l border-border py-1 pl-3">
                        {run.isPending ? (
                          <Skeleton className="h-10 w-full" />
                        ) : run.isError ? (
                          <PanelError title="Could not load run" error={run.error} />
                        ) : (
                          run.data.jobs.map((job) => (
                            <div key={job.id} className="grid gap-0.5 py-1">
                              <span className="flex items-center gap-2 text-sm font-medium">
                                <RunIcon status={job.status} conclusion={job.conclusion} />
                                {job.name}
                                <span className="text-xs text-muted-foreground">
                                  {job.conclusion ?? job.status}
                                </span>
                              </span>
                              {job.steps.map((step) => (
                                <span
                                  key={step.number}
                                  className="ml-6 flex items-center gap-2 text-xs text-muted-foreground"
                                >
                                  <RunIcon status={step.status} conclusion={step.conclusion} />
                                  {step.name}
                                </span>
                              ))}
                            </div>
                          ))
                        )}
                      </div>
                    ) : null}
                  </div>
                ))
              )}
            </div>
          </ScrollArea>
        </TabsContent>

        <TabsContent value="releases" className="min-h-0 flex-1">
          <ScrollArea className="h-full min-w-0">
            <div className="grid gap-2 p-3">
              {releases.isPending ? (
                <Loading />
              ) : releases.isError ? (
                <PanelError title="Could not load releases" error={releases.error} />
              ) : releases.data.items.length === 0 ? (
                <p className="text-sm text-muted-foreground">No releases.</p>
              ) : (
                releases.data.items.map((release) => (
                  <div key={release.id} className="grid gap-1 rounded-md border border-border p-3">
                    <span className="flex flex-wrap items-center gap-2">
                      <Tag className="size-4 text-muted-foreground" />
                      <span className="font-medium">{release.name || release.tag}</span>
                      <Badge variant="outline">{release.tag}</Badge>
                      {release.draft ? <Badge variant="secondary">draft</Badge> : null}
                      {release.prerelease ? <Badge variant="secondary">pre-release</Badge> : null}
                      <span className="text-xs text-muted-foreground">
                        {relativeTime(release.publishedAt ?? release.createdAt)}
                      </span>
                    </span>
                    <MarkdownBody text={release.body} empty="No release notes." />
                    {release.assets.length ? (
                      <span className="flex flex-wrap gap-2 text-xs text-muted-foreground">
                        {release.assets.map((asset) => (
                          <span key={asset.id} className="inline-flex items-center gap-1">
                            <Package className="size-3.5" /> {asset.name} ({asset.size} B,{' '}
                            {asset.downloads} downloads)
                          </span>
                        ))}
                      </span>
                    ) : null}
                  </div>
                ))
              )}
            </div>
          </ScrollArea>
        </TabsContent>

        <TabsContent value="security" className="flex min-h-0 flex-1 flex-col">
          <SecurityTab fullName={fullName} />
        </TabsContent>
      </Tabs>

      <CreateDialog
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
  const trpc = useTRPC();
  const { owner, repo } = splitRepo(fullName);
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [head, setHead] = useState('');
  const [baseBranch, setBaseBranch] = useState(defaultBranch);
  const [draft, setDraft] = useState(false);

  const createIssue = useMutation(
    trpc.integrations.githubCreateIssue.mutationOptions({
      onSuccess: (data) => {
        toast.add({ title: `Issue #${data.number} created` });
        onCreated({ kind: 'issue', repo: fullName, number: data.number });
      },
      onError: (error) =>
        toast.add({ title: 'Could not create issue', description: error.message }),
    }),
  );
  const createPull = useMutation(
    trpc.integrations.githubCreatePullRequest.mutationOptions({
      onSuccess: (data) => {
        toast.add({ title: `Pull request #${data.number} created` });
        onCreated({ kind: 'pull', repo: fullName, number: data.number });
      },
      onError: (error) =>
        toast.add({ title: 'Could not create pull request', description: error.message }),
    }),
  );
  const pending = createIssue.isPending || createPull.isPending;

  return (
    <Dialog open={kind !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>{kind === 'issue' ? 'New issue' : 'New pull request'}</DialogTitle>
        </DialogHeader>
        <div className="grid gap-2">
          {kind === 'pull' ? (
            <div className="flex items-center gap-2 text-xs">
              <select
                aria-label="Head branch"
                className={selectClassName}
                value={head}
                onChange={(event) => setHead(event.target.value)}
              >
                <option value="">Head branch…</option>
                {branches.map((branch) => (
                  <option key={branch} value={branch}>
                    {branch}
                  </option>
                ))}
              </select>
              <span>→</span>
              <select
                aria-label="Base branch"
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
                Draft
              </label>
            </div>
          ) : null}
          <Input
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            placeholder="Title"
          />
          <Textarea
            value={body}
            onChange={(event) => setBody(event.target.value)}
            placeholder="Description (markdown supported)"
            rows={6}
          />
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button
            disabled={pending || !title.trim() || (kind === 'pull' && !head)}
            onClick={() =>
              kind === 'issue'
                ? createIssue.mutate({ owner, repo, title: title.trim(), body })
                : createPull.mutate({
                    owner,
                    repo,
                    title: title.trim(),
                    body,
                    head,
                    base: baseBranch,
                    draft,
                  })
            }
          >
            {pending ? 'Creating…' : kind === 'issue' ? 'Create issue' : 'Create pull request'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
