import { useMutation, useQuery } from '@tanstack/react-query';
import {
  Ban,
  CheckCircle2,
  ChevronDown,
  Download,
  LoaderCircle,
  Play,
  PlayCircle,
  RotateCcw,
  Search,
  Trash2,
  XCircle,
} from 'lucide-react';
import { useMemo, useState } from 'react';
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
import { toast } from '@/components/ui/toast';
import i18n from '@/i18n';
import { formatCount } from '@/lib/number-format/format-count';
import { useTRPC } from '@/lib/trpc';
import {
  formatBytes,
  githubErrorToast,
  relativeTime,
  saveBase64Download,
  selectClassName,
  splitRepo,
  UserChip,
  useInvalidateGitHub,
} from './shared';
import {
  ActionsUsage,
  StarterWorkflows,
  type WorkflowDraft,
  WorkflowFileDialog,
} from './workflow-file';

export function RunIcon({
  status,
  conclusion,
}: {
  status: string | null;
  conclusion: string | null;
}) {
  if (status !== 'completed') return <LoaderCircle className="size-4 animate-spin text-warning" />;
  if (conclusion === 'success') return <CheckCircle2 className="size-4 text-success" />;
  if (conclusion === 'failure' || conclusion === 'timed_out')
    return <XCircle className="size-4 text-destructive" />;
  return <PlayCircle className="size-4 text-muted-foreground" />;
}

const STATUS_KEYS: Record<string, string> = {
  active: 'stateActive',
  deleted: 'stateDeleted',
  disabled_fork: 'stateDisabledFork',
  disabled_inactivity: 'stateDisabledInactivity',
  disabled_manually: 'stateDisabledManually',
  success: 'statusSuccess',
  failure: 'statusFailure',
  cancelled: 'statusCancelled',
  skipped: 'statusSkipped',
  timed_out: 'statusTimedOut',
  action_required: 'statusActionRequired',
  neutral: 'statusNeutral',
  stale: 'statusStale',
  startup_failure: 'statusStartupFailure',
  queued: 'statusQueued',
  in_progress: 'statusInProgress',
  completed: 'statusCompleted',
  waiting: 'statusWaiting',
  requested: 'statusRequested',
  pending: 'statusPending',
  online: 'statusOnline',
  offline: 'statusOffline',
};

/** Localised GitHub state/conclusion/status label; unknown values pass through. */
export function actionsStatusLabel(t: (key: string) => string, value: string): string {
  const key = STATUS_KEYS[value];
  return key ? t(`repository.actions.${key}`) : value;
}

function Loading() {
  return (
    <div className="grid gap-2 p-3">
      <Skeleton className="h-5 w-1/2" />
      <Skeleton className="h-16 w-full" />
    </div>
  );
}

/** Actions tab: workflows (dispatch/enable), runs (re-run/cancel/delete,
 * job logs + annotations, artifacts), caches and self-hosted runners. */
export function ActionsTab({
  fullName,
  defaultBranch,
}: {
  fullName: string;
  defaultBranch: string;
}) {
  const { t } = useTranslation();
  const trpc = useTRPC();
  const invalidate = useInvalidateGitHub();
  const { owner, repo } = splitRepo(fullName);
  const base = { owner, repo };
  const [runId, setRunId] = useState<number | null>(null);
  const [dispatchPath, setDispatchPath] = useState<string | null>(null);
  const [showCaches, setShowCaches] = useState(false);
  const [showRunners, setShowRunners] = useState(false);
  const [showStarters, setShowStarters] = useState(false);
  const [showUsage, setShowUsage] = useState(false);
  const [workflowDraft, setWorkflowDraft] = useState<WorkflowDraft | null>(null);

  const workflows = useQuery(trpc.integrations.githubWorkflows.queryOptions(base));
  const runs = useQuery(trpc.integrations.githubActionRuns.queryOptions(base));
  const run = useQuery({
    ...trpc.integrations.githubActionRun.queryOptions({ ...base, runId: runId ?? 0 }),
    enabled: runId !== null,
  });
  const artifacts = useQuery({
    ...trpc.integrations.githubRunArtifacts.queryOptions({ ...base, runId: runId ?? 0 }),
    enabled: runId !== null,
  });
  const caches = useQuery({
    ...trpc.integrations.githubActionsCaches.queryOptions(base),
    enabled: showCaches,
  });
  const runners = useQuery({
    ...trpc.integrations.githubRunners.queryOptions(base),
    enabled: showRunners,
  });

  const done = (successKey: string, failureKey: string) => ({
    onSuccess: () => {
      toast.add({ title: t(`repository.actions.${successKey}`) });
      invalidate();
    },
    onError: githubErrorToast(t(`repository.actions.${failureKey}`)),
  });
  const setWorkflowState = useMutation(
    trpc.integrations.githubSetWorkflowState.mutationOptions(
      done('workflowUpdated', 'workflowUpdateFailed'),
    ),
  );
  const rerun = useMutation(
    trpc.integrations.githubRerunWorkflowRun.mutationOptions(
      done('rerunRequested', 'rerunRequestFailed'),
    ),
  );
  const cancel = useMutation(
    trpc.integrations.githubCancelWorkflowRun.mutationOptions(
      done('cancelRequested', 'cancelRequestFailed'),
    ),
  );
  const deleteRun = useMutation(
    trpc.integrations.githubDeleteWorkflowRun.mutationOptions(
      done('runDeleted', 'runDeleteFailed'),
    ),
  );
  const downloadArtifact = useMutation(
    trpc.integrations.githubDownloadArtifact.mutationOptions({
      onSuccess: (data) => saveBase64Download(data.filename, data.dataBase64),
      onError: githubErrorToast(t('repository.actions.couldNotDownloadArtifact')),
    }),
  );
  const deleteArtifact = useMutation(
    trpc.integrations.githubDeleteArtifact.mutationOptions(
      done('artifactDeleted', 'artifactDeleteFailed'),
    ),
  );
  const deleteCache = useMutation(
    trpc.integrations.githubDeleteActionsCache.mutationOptions(
      done('cacheDeleted', 'cacheDeleteFailed'),
    ),
  );

  return (
    <ScrollArea className="h-full min-w-0">
      <div className="grid gap-3 p-2">
        <section className="grid gap-0.5">
          <h3 className="px-2 text-xs font-semibold tracking-wide text-muted-foreground uppercase">
            {t('repository.actions.workflows')}
          </h3>
          {workflows.isPending ? (
            <Loading />
          ) : workflows.isError ? (
            <PanelError
              title={t('repository.actions.couldNotLoadWorkflows')}
              error={workflows.error}
            />
          ) : workflows.data.items.length === 0 ? (
            <p className="px-2 py-1 text-sm text-muted-foreground">
              {t('repository.actions.noWorkflows')}
            </p>
          ) : (
            workflows.data.items.map((workflow) => (
              <div
                key={workflow.id}
                className="flex min-w-0 flex-wrap items-center gap-2 rounded-md px-2 py-1.5 text-sm hover:bg-accent"
              >
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-medium">{workflow.name}</span>
                  <span className="block truncate text-xs text-muted-foreground">
                    {t('repository.actions.updated', {
                      path: workflow.path,
                      time: relativeTime(workflow.updatedAt ?? ''),
                    })}
                  </span>
                </span>
                <Badge variant={workflow.state === 'active' ? 'outline' : 'secondary'}>
                  {actionsStatusLabel(t, workflow.state)}
                </Badge>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => setWorkflowDraft({ path: workflow.path, yaml: '', isNew: false })}
                >
                  {t('repository.actions.viewEdit')}
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  disabled={workflow.state !== 'active'}
                  onClick={() => setDispatchPath(workflow.path)}
                >
                  <Play className="size-3.5" /> {t('repository.actions.runWorkflow')}
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  disabled={setWorkflowState.isPending}
                  onClick={() =>
                    setWorkflowState.mutate({
                      ...base,
                      workflowId: workflow.id,
                      enabled: workflow.state !== 'active',
                    })
                  }
                >
                  {workflow.state === 'active'
                    ? t('repository.actions.disable')
                    : t('repository.actions.enable')}
                </Button>
              </div>
            ))
          )}
        </section>

        <section className="grid gap-0.5">
          <h3 className="px-2 text-xs font-semibold tracking-wide text-muted-foreground uppercase">
            {t('repository.actions.workflowRuns')}
          </h3>
          {runs.isPending ? (
            <Loading />
          ) : runs.isError ? (
            <PanelError title={t('repository.actions.couldNotLoadRuns')} error={runs.error} />
          ) : runs.data.items.length === 0 ? (
            <p className="px-2 py-1 text-sm text-muted-foreground">
              {t('repository.actions.noRuns')}
            </p>
          ) : (
            runs.data.items.map((item) => (
              <div key={item.id} className="min-w-0">
                <div className="flex min-w-0 flex-wrap items-start gap-2 rounded-md px-2 py-2 hover:bg-accent">
                  <button
                    type="button"
                    className="flex min-w-0 flex-1 items-start gap-2 text-left"
                    onClick={() => setRunId(runId === item.id ? null : item.id)}
                  >
                    <span className="mt-0.5 shrink-0">
                      <RunIcon status={item.status} conclusion={item.conclusion} />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium">
                        {item.name} #{item.runNumber}
                      </span>
                      <span className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                        {item.displayTitle} · {item.branch} · {item.event} ·{' '}
                        <UserChip user={item.actor} /> · {relativeTime(item.createdAt)}
                      </span>
                    </span>
                    <Badge variant="outline">
                      {actionsStatusLabel(t, item.conclusion ?? item.status ?? '')}
                    </Badge>
                    <ChevronDown
                      className={`size-4 shrink-0 text-muted-foreground transition-transform ${runId === item.id ? 'rotate-180' : ''}`}
                    />
                  </button>
                  <span className="flex shrink-0 items-center gap-1">
                    {item.status !== 'completed' ? (
                      <Button
                        size="sm"
                        variant="ghost"
                        disabled={cancel.isPending}
                        onClick={() => cancel.mutate({ ...base, runId: item.id })}
                      >
                        <Ban className="size-3.5" /> {t('repository.actions.cancel')}
                      </Button>
                    ) : (
                      <>
                        <Button
                          size="sm"
                          variant="ghost"
                          disabled={rerun.isPending}
                          onClick={() =>
                            rerun.mutate({ ...base, runId: item.id, failedOnly: false })
                          }
                        >
                          <RotateCcw className="size-3.5" /> {t('repository.actions.rerun')}
                        </Button>
                        {item.conclusion === 'failure' ? (
                          <Button
                            size="sm"
                            variant="ghost"
                            disabled={rerun.isPending}
                            onClick={() =>
                              rerun.mutate({ ...base, runId: item.id, failedOnly: true })
                            }
                          >
                            {t('repository.actions.rerunFailedJobs')}
                          </Button>
                        ) : null}
                      </>
                    )}
                    <Button
                      size="sm"
                      variant="ghost"
                      aria-label={t('repository.actions.deleteRun', { number: item.runNumber })}
                      disabled={deleteRun.isPending}
                      onClick={() => {
                        if (runId === item.id) setRunId(null);
                        deleteRun.mutate({ ...base, runId: item.id });
                      }}
                    >
                      <Trash2 className="size-3.5" />
                    </Button>
                  </span>
                </div>
                {runId === item.id ? (
                  <div className="ml-8 grid gap-2 border-l border-border py-1 pl-3">
                    {run.isPending ? (
                      <Skeleton className="h-10 w-full" />
                    ) : run.isError ? (
                      <PanelError
                        title={t('repository.actions.couldNotLoadRun')}
                        error={run.error}
                      />
                    ) : (
                      run.data.jobs.map((job) => (
                        <JobDetail key={job.id} fullName={fullName} job={job} />
                      ))
                    )}
                    <PendingDeployments fullName={fullName} runId={item.id} />
                    <div className="grid gap-1 py-1">
                      <h4 className="text-xs font-semibold text-muted-foreground">
                        {t('repository.actions.artifacts')}
                      </h4>
                      {artifacts.isPending ? (
                        <Skeleton className="h-6 w-1/2" />
                      ) : artifacts.isError ? (
                        <PanelError
                          title={t('repository.actions.couldNotLoadArtifacts')}
                          error={artifacts.error}
                        />
                      ) : artifacts.data.items.length === 0 ? (
                        <p className="text-xs text-muted-foreground">
                          {t('repository.actions.noArtifacts')}
                        </p>
                      ) : (
                        artifacts.data.items.map((artifact) => (
                          <div
                            key={artifact.id}
                            className="flex min-w-0 flex-wrap items-center gap-2 text-sm"
                          >
                            <span className="min-w-0 flex-1 truncate">
                              {artifact.name}
                              <span className="ml-2 text-xs text-muted-foreground">
                                {formatBytes(artifact.size)}
                                {artifact.expired ? ` · ${t('repository.actions.expired')}` : ''}
                              </span>
                            </span>
                            <Button
                              size="sm"
                              variant="ghost"
                              disabled={artifact.expired || downloadArtifact.isPending}
                              onClick={() =>
                                downloadArtifact.mutate({
                                  ...base,
                                  artifactId: artifact.id,
                                  name: artifact.name,
                                })
                              }
                            >
                              <Download className="size-3.5" /> {t('repository.actions.download')}
                            </Button>
                            <Button
                              size="sm"
                              variant="ghost"
                              aria-label={t('repository.actions.deleteArtifact', {
                                name: artifact.name,
                              })}
                              disabled={deleteArtifact.isPending}
                              onClick={() =>
                                deleteArtifact.mutate({ ...base, artifactId: artifact.id })
                              }
                            >
                              <Trash2 className="size-3.5" />
                            </Button>
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                ) : null}
              </div>
            ))
          )}
        </section>

        <section className="grid gap-0.5">
          <button
            type="button"
            className="flex items-center gap-1 px-2 text-left text-xs font-semibold tracking-wide text-muted-foreground uppercase"
            onClick={() => setShowStarters(!showStarters)}
          >
            {t('repository.actions.newWorkflow')}
            <ChevronDown
              className={`size-3.5 transition-transform ${showStarters ? 'rotate-180' : ''}`}
            />
          </button>
          {showStarters ? <StarterWorkflows fullName={fullName} onPick={setWorkflowDraft} /> : null}
        </section>

        <section className="grid gap-0.5">
          <button
            type="button"
            className="flex items-center gap-1 px-2 text-left text-xs font-semibold tracking-wide text-muted-foreground uppercase"
            onClick={() => setShowUsage(!showUsage)}
          >
            {t('repository.actions.usageBilling')}
            <ChevronDown
              className={`size-3.5 transition-transform ${showUsage ? 'rotate-180' : ''}`}
            />
          </button>
          {showUsage ? <ActionsUsage fullName={fullName} /> : null}
        </section>

        <section className="grid gap-0.5">
          <button
            type="button"
            className="flex items-center gap-1 px-2 text-left text-xs font-semibold tracking-wide text-muted-foreground uppercase"
            onClick={() => setShowCaches(!showCaches)}
          >
            {t('repository.actions.caches')}
            <ChevronDown
              className={`size-3.5 transition-transform ${showCaches ? 'rotate-180' : ''}`}
            />
          </button>
          {showCaches ? (
            caches.isPending ? (
              <Loading />
            ) : caches.isError ? (
              <PanelError title={t('repository.actions.couldNotLoadCaches')} error={caches.error} />
            ) : (
              <>
                <p className="px-2 text-xs text-muted-foreground">
                  {t('repository.actions.activeCaches', {
                    count: caches.data.usageCount ?? caches.data.total,
                  })}
                  {caches.data.usageBytes !== null
                    ? ` · ${t('repository.actions.cacheUsed', { size: formatBytes(caches.data.usageBytes) })}`
                    : ''}
                </p>
                {caches.data.items.length === 0 ? (
                  <p className="px-2 py-1 text-sm text-muted-foreground">
                    {t('repository.actions.noCaches')}
                  </p>
                ) : (
                  caches.data.items.map((cache) => (
                    <div
                      key={cache.id}
                      className="flex min-w-0 flex-wrap items-center gap-2 rounded-md px-2 py-1.5 text-sm hover:bg-accent"
                    >
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-mono text-xs">{cache.key}</span>
                        <span className="block text-xs text-muted-foreground">
                          {t('repository.actions.cacheAccessed', {
                            ref: cache.ref,
                            size: formatBytes(cache.size ?? 0),
                            time: relativeTime(cache.lastAccessedAt),
                          })}
                        </span>
                      </span>
                      <Button
                        size="sm"
                        variant="ghost"
                        aria-label={t('repository.actions.deleteCache', { key: cache.key })}
                        disabled={deleteCache.isPending || cache.id === undefined}
                        onClick={() => {
                          if (cache.id !== undefined) {
                            deleteCache.mutate({ ...base, cacheId: cache.id });
                          }
                        }}
                      >
                        <Trash2 className="size-3.5" />
                      </Button>
                    </div>
                  ))
                )}
              </>
            )
          ) : null}
        </section>

        <section className="grid gap-0.5">
          <button
            type="button"
            className="flex items-center gap-1 px-2 text-left text-xs font-semibold tracking-wide text-muted-foreground uppercase"
            onClick={() => setShowRunners(!showRunners)}
          >
            {t('repository.actions.selfHostedRunners')}
            <ChevronDown
              className={`size-3.5 transition-transform ${showRunners ? 'rotate-180' : ''}`}
            />
          </button>
          {showRunners ? (
            runners.isPending ? (
              <Loading />
            ) : runners.isError ? (
              <PanelError
                title={t('repository.actions.couldNotLoadRunners')}
                error={runners.error}
              />
            ) : runners.data.items.length === 0 ? (
              <p className="px-2 py-1 text-sm text-muted-foreground">
                {t('repository.actions.noRunners')}
              </p>
            ) : (
              runners.data.items.map((runner) => (
                <div
                  key={runner.id}
                  className="flex min-w-0 flex-wrap items-center gap-2 rounded-md px-2 py-1.5 text-sm hover:bg-accent"
                >
                  <span className="min-w-0 flex-1 truncate font-medium">{runner.name}</span>
                  <span className="text-xs text-muted-foreground">{runner.os}</span>
                  {runner.labels.map((label) => (
                    <Badge key={label} variant="secondary" className="px-1.5 text-[10px]">
                      {label}
                    </Badge>
                  ))}
                  <Badge variant={runner.status === 'online' ? 'outline' : 'secondary'}>
                    {runner.busy
                      ? t('repository.actions.busy')
                      : actionsStatusLabel(t, runner.status)}
                  </Badge>
                </div>
              ))
            )
          ) : null}
        </section>
      </div>

      <WorkflowFileDialog
        fullName={fullName}
        defaultBranch={defaultBranch}
        draft={workflowDraft}
        onClose={() => setWorkflowDraft(null)}
      />
      <DispatchDialog
        fullName={fullName}
        defaultBranch={defaultBranch}
        path={dispatchPath}
        onClose={() => setDispatchPath(null)}
      />
    </ScrollArea>
  );
}

interface JobShape {
  id: number;
  name: string;
  status: string;
  conclusion: string | null;
  steps: Array<{ name: string; status: string; conclusion: string | null; number: number }>;
}

/** Pending deployment approvals for the expanded run (slice 7, §7). */
function PendingDeployments({ fullName, runId }: { fullName: string; runId: number }) {
  const { t } = useTranslation();
  const trpc = useTRPC();
  const invalidate = useInvalidateGitHub();
  const base = splitRepo(fullName);
  const pending = useQuery(
    trpc.integrations.githubPendingDeployments.queryOptions({ ...base, runId }),
  );
  const review = useMutation(
    trpc.integrations.githubReviewPendingDeployments.mutationOptions({
      onSuccess: () => {
        toast.add({ title: t('repository.actions.deploymentReviewSubmitted') });
        invalidate();
      },
      onError: githubErrorToast(t('repository.actions.couldNotReviewDeployment')),
    }),
  );
  if (!pending.data?.items.length) return null;
  return (
    <div className="grid gap-1 py-1">
      <h4 className="text-xs font-semibold text-muted-foreground">
        {t('repository.actions.pendingDeployments')}
      </h4>
      {pending.data.items.map((item) => (
        <div key={item.environmentId} className="flex flex-wrap items-center gap-2 text-sm">
          <span className="min-w-0 flex-1 truncate">
            {item.environmentName}
            {item.waitTimer > 0 ? (
              <span className="ml-2 text-xs text-muted-foreground">
                {t('repository.actions.waitTimer', { minutes: item.waitTimer })}
              </span>
            ) : null}
          </span>
          <Button
            size="sm"
            disabled={!item.currentUserCanApprove || review.isPending}
            onClick={() =>
              review.mutate({
                ...base,
                runId,
                environmentIds: item.environmentId ? [item.environmentId] : [],
                state: 'approved',
              })
            }
          >
            {t('repository.actions.approve')}
          </Button>
          <Button
            size="sm"
            variant="destructive"
            disabled={!item.currentUserCanApprove || review.isPending}
            onClick={() =>
              review.mutate({
                ...base,
                runId,
                environmentIds: item.environmentId ? [item.environmentId] : [],
                state: 'rejected',
              })
            }
          >
            {t('repository.actions.reject')}
          </Button>
        </div>
      ))}
    </div>
  );
}

function JobDetail({ fullName, job }: { fullName: string; job: JobShape }) {
  const { t } = useTranslation();
  const trpc = useTRPC();
  const base = splitRepo(fullName);
  const [showLogs, setShowLogs] = useState(false);
  const [logSearch, setLogSearch] = useState('');
  const logs = useQuery({
    ...trpc.integrations.githubJobLogs.queryOptions({ ...base, jobId: job.id }),
    enabled: showLogs,
  });
  const annotations = useQuery({
    ...trpc.integrations.githubJobAnnotations.queryOptions({ ...base, jobId: job.id }),
    enabled: showLogs,
  });
  const visibleLog = useMemo(() => {
    const text = logs.data?.text ?? '';
    if (!logSearch.trim()) return text;
    const needle = logSearch.toLowerCase();
    return text
      .split('\n')
      .filter((line) => line.toLowerCase().includes(needle))
      .join('\n');
  }, [logs.data?.text, logSearch]);

  return (
    <div className="grid gap-0.5 py-1">
      <span className="flex flex-wrap items-center gap-2 text-sm font-medium">
        <RunIcon status={job.status} conclusion={job.conclusion} />
        {job.name}
        <span className="text-xs text-muted-foreground">
          {actionsStatusLabel(t, job.conclusion ?? job.status)}
        </span>
        <Button size="sm" variant="ghost" onClick={() => setShowLogs(!showLogs)}>
          {showLogs ? t('repository.actions.hideLogs') : t('repository.actions.logs')}
        </Button>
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
      {showLogs ? (
        <div className="ml-6 grid gap-2 py-1">
          {annotations.data && annotations.data.length > 0 ? (
            <div className="grid gap-1">
              {annotations.data.map((annotation) => (
                <div
                  key={`${annotation.path}-${annotation.startLine}-${annotation.level}-${annotation.message}`}
                  className="rounded-md border border-border px-2 py-1 text-xs"
                >
                  <Badge
                    variant={annotation.level === 'failure' ? 'destructive' : 'secondary'}
                    className="mr-2 px-1.5 text-[10px]"
                  >
                    {annotation.level === 'failure'
                      ? t('repository.actions.levelFailure')
                      : annotation.level === 'warning'
                        ? t('repository.actions.levelWarning')
                        : annotation.level === 'notice'
                          ? t('repository.actions.levelNotice')
                          : annotation.level}
                  </Badge>
                  <span className="font-mono">
                    {annotation.path}:{annotation.startLine}
                  </span>{' '}
                  {annotation.title ? (
                    <span className="font-medium">{annotation.title} — </span>
                  ) : null}
                  {annotation.message}
                </div>
              ))}
            </div>
          ) : null}
          <div className="flex flex-wrap items-center gap-2">
            <span className="relative min-w-0 flex-1">
              <Search className="absolute top-1/2 left-2 size-3.5 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={logSearch}
                onChange={(event) => setLogSearch(event.target.value)}
                placeholder={t('repository.actions.searchLogsPlaceholder')}
                aria-label={t('repository.actions.searchLogs')}
                className="h-7 pl-7 text-xs"
              />
            </span>
            <Button
              size="sm"
              variant="outline"
              disabled={!logs.data}
              onClick={() =>
                logs.data &&
                saveBase64Download(
                  `${job.name.replace(/[^A-Za-z0-9_-]+/g, '-')}.log`,
                  btoa(unescape(encodeURIComponent(logs.data.text))),
                )
              }
            >
              <Download className="size-3.5" /> {t('repository.actions.downloadLog')}
            </Button>
          </div>
          {logs.isPending ? (
            <Skeleton className="h-24 w-full" />
          ) : logs.isError ? (
            <PanelError title={t('repository.actions.couldNotLoadLogs')} error={logs.error} />
          ) : (
            <>
              {logs.data.truncated ? (
                <p className="text-xs text-muted-foreground">
                  {t('repository.actions.logTruncated', {
                    count: formatCount(logs.data.totalChars, i18n.language),
                  })}
                </p>
              ) : null}
              <pre className="max-h-96 min-w-0 overflow-auto rounded-md bg-muted/50 p-2 font-mono text-[11px] break-all whitespace-pre-wrap">
                {visibleLog || t('repository.actions.noMatchingLogLines')}
              </pre>
            </>
          )}
        </div>
      ) : null}
    </div>
  );
}

function DispatchDialog({
  fullName,
  defaultBranch,
  path,
  onClose,
}: {
  fullName: string;
  defaultBranch: string;
  path: string | null;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const trpc = useTRPC();
  const invalidate = useInvalidateGitHub();
  const base = splitRepo(fullName);
  const [ref, setRef] = useState(defaultBranch);
  const [values, setValues] = useState<Record<string, string>>({});
  const definition = useQuery({
    ...trpc.integrations.githubWorkflowDispatchInputs.queryOptions({
      ...base,
      path: path ?? '',
    }),
    enabled: path !== null,
  });
  const dispatch = useMutation(
    trpc.integrations.githubDispatchWorkflow.mutationOptions({
      onSuccess: () => {
        toast.add({ title: t('repository.actions.workflowRunRequested') });
        invalidate();
        onClose();
      },
      onError: githubErrorToast(t('repository.actions.couldNotRunWorkflow')),
    }),
  );
  const inputs = definition.data?.inputs ?? [];
  const missingRequired = inputs.some(
    (input) => input.required && !(values[input.name] ?? input.defaultValue).trim(),
  );

  return (
    <Dialog open={path !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>{t('repository.actions.runWorkflow')}</DialogTitle>
        </DialogHeader>
        <div className="grid gap-2">
          <p className="truncate text-xs text-muted-foreground">{path}</p>
          {definition.isPending ? (
            <Skeleton className="h-16 w-full" />
          ) : definition.isError ? (
            <PanelError
              title={t('repository.actions.couldNotLoadInputs')}
              error={definition.error}
            />
          ) : !definition.data.dispatchable ? (
            <p className="text-sm text-muted-foreground">
              {t('repository.actions.notDispatchable')}
            </p>
          ) : (
            <>
              <div className="grid gap-1 text-xs">
                {t('repository.actions.branchOrTag')}
                <Input value={ref} onChange={(event) => setRef(event.target.value)} />
              </div>
              {inputs.map((input) => (
                <div key={input.name} className="grid gap-1 text-xs">
                  {input.name}
                  {input.required ? ' *' : ''}
                  {input.description ? (
                    <span className="text-muted-foreground">{input.description}</span>
                  ) : null}
                  {input.type === 'choice' && input.options.length > 0 ? (
                    <select
                      aria-label={input.name}
                      className={selectClassName}
                      value={values[input.name] ?? input.defaultValue}
                      onChange={(event) =>
                        setValues({ ...values, [input.name]: event.target.value })
                      }
                    >
                      {input.options.map((option) => (
                        <option key={option} value={option}>
                          {option}
                        </option>
                      ))}
                    </select>
                  ) : input.type === 'boolean' ? (
                    <select
                      aria-label={input.name}
                      className={selectClassName}
                      value={values[input.name] ?? input.defaultValue ?? 'false'}
                      onChange={(event) =>
                        setValues({ ...values, [input.name]: event.target.value })
                      }
                    >
                      <option value="false">false</option>
                      <option value="true">true</option>
                    </select>
                  ) : (
                    <Input
                      value={values[input.name] ?? input.defaultValue}
                      onChange={(event) =>
                        setValues({ ...values, [input.name]: event.target.value })
                      }
                    />
                  )}
                </div>
              ))}
            </>
          )}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            {t('repository.actions.cancel')}
          </Button>
          <Button
            disabled={
              dispatch.isPending ||
              !definition.data?.dispatchable ||
              !ref.trim() ||
              missingRequired ||
              !path
            }
            onClick={() =>
              path &&
              dispatch.mutate({
                ...base,
                workflowId: path.split('/').pop() ?? path,
                ref: ref.trim(),
                inputs: Object.fromEntries(
                  inputs.map((input) => [input.name, values[input.name] ?? input.defaultValue]),
                ),
              })
            }
          >
            {dispatch.isPending
              ? t('repository.actions.running')
              : t('repository.actions.runWorkflow')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
