<<<<<<<< HEAD:plugins/forge/components/github/actions/actions-tab.tsx
========
/** Part 1 of 2 — split from ../actions.tsx; entry re-exports all parts. */

import { PanelError } from '@dockflow/lib/components/PanelStates';
import { Badge } from '@dockflow/lib/components/ui/badge';
import { Button } from '@dockflow/lib/components/ui/button';
import { ScrollArea } from '@dockflow/lib/components/ui/scroll-area';
import { Skeleton } from '@dockflow/lib/components/ui/skeleton';
import { toast } from '@dockflow/lib/components/ui/toast';
>>>>>>>> origin/agent/strangler-database:plugins/forge/components/github/actions/part-01.tsx
import { useMutation, useQuery } from '@tanstack/react-query';
import { Ban, ChevronDown, Download, Play, RotateCcw, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
<<<<<<<< HEAD:plugins/forge/components/github/actions/actions-tab.tsx
import { PanelError } from '@/components/panel-error';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Skeleton } from '@/components/ui/skeleton';
import { toast } from '@/components/ui/toast';
import { useTRPC } from '@/lib/trpc';
import { ActionsUsage } from '../actions-usage';
import { formatBytes } from '../format-bytes';
import { githubErrorToast } from '../github-error-toast';
import { relativeTime } from '../relative-time';
import { saveBase64Download } from '../save-base64-download';
import { splitRepo } from '../split-repo';
import { StarterWorkflows } from '../starter-workflows';
import { useInvalidateGitHub } from '../use-invalidate-git-hub';
import { UserChip } from '../user-chip';
import type { WorkflowDraft } from '../workflow-file';
import { WorkflowFileDialog } from '../workflow-file-dialog';
import { actionsStatusLabel } from './actions-status-label';
import { DispatchDialog } from './dispatch-dialog';
import { JobDetail } from './job-detail';
import { Loading } from './loading';
import { PendingDeployments } from './pending-deployments';
import { RunIcon } from './run-icon';
========
import { getForgeHost } from '../../forge-host/get-forge-host';
import {
  formatBytes,
  githubErrorToast,
  relativeTime,
  saveBase64Download,
  splitRepo,
  UserChip,
  useInvalidateGitHub,
} from '../shared';
import {
  ActionsUsage,
  StarterWorkflows,
  type WorkflowDraft,
  WorkflowFileDialog,
} from '../workflow-file';
import { DispatchDialog, JobDetail } from './part-02';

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

export const STATUS_KEYS: Record<string, string> = {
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

export function Loading() {
  return (
    <div className="grid gap-2 p-3">
      <Skeleton className="h-5 w-1/2" />
      <Skeleton className="h-16 w-full" />
    </div>
  );
}
>>>>>>>> origin/agent/strangler-database:plugins/forge/components/github/actions/part-01.tsx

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
  const trpc = getForgeHost().useForgeApi();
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
                  <Button
                    variant="plain"
                    size="none"
                    type="button"
                    className="flex min-w-0 flex-1 items-start gap-2 text-start"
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
                  </Button>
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
                  <div className="ms-8 grid gap-2 border-s border-border py-1 ps-3">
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
                              <span className="ms-2 text-xs text-muted-foreground">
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
          <Button
            variant="plain"
            size="none"
            type="button"
            className="flex items-center gap-1 px-2 text-start text-xs font-semibold tracking-wide text-muted-foreground uppercase"
            onClick={() => setShowStarters(!showStarters)}
          >
            {t('repository.actions.newWorkflow')}
            <ChevronDown
              className={`size-3.5 transition-transform ${showStarters ? 'rotate-180' : ''}`}
            />
          </Button>
          {showStarters ? <StarterWorkflows fullName={fullName} onPick={setWorkflowDraft} /> : null}
        </section>

        <section className="grid gap-0.5">
          <Button
            variant="plain"
            size="none"
            type="button"
            className="flex items-center gap-1 px-2 text-start text-xs font-semibold tracking-wide text-muted-foreground uppercase"
            onClick={() => setShowUsage(!showUsage)}
          >
            {t('repository.actions.usageBilling')}
            <ChevronDown
              className={`size-3.5 transition-transform ${showUsage ? 'rotate-180' : ''}`}
            />
          </Button>
          {showUsage ? <ActionsUsage fullName={fullName} /> : null}
        </section>

        <section className="grid gap-0.5">
          <Button
            variant="plain"
            size="none"
            type="button"
            className="flex items-center gap-1 px-2 text-start text-xs font-semibold tracking-wide text-muted-foreground uppercase"
            onClick={() => setShowCaches(!showCaches)}
          >
            {t('repository.actions.caches')}
            <ChevronDown
              className={`size-3.5 transition-transform ${showCaches ? 'rotate-180' : ''}`}
            />
          </Button>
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
          <Button
            variant="plain"
            size="none"
            type="button"
            className="flex items-center gap-1 px-2 text-start text-xs font-semibold tracking-wide text-muted-foreground uppercase"
            onClick={() => setShowRunners(!showRunners)}
          >
            {t('repository.actions.selfHostedRunners')}
            <ChevronDown
              className={`size-3.5 transition-transform ${showRunners ? 'rotate-180' : ''}`}
            />
          </Button>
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
                    <Badge key={label} variant="secondary" className="px-1.5 text-mini">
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
<<<<<<<< HEAD:plugins/forge/components/github/actions/actions-tab.tsx
========

export interface JobShape {
  id: number;
  name: string;
  status: string;
  conclusion: string | null;
  steps: Array<{ name: string; status: string; conclusion: string | null; number: number }>;
}

/** Pending deployment approvals for the expanded run (slice 7, §7). */
export function PendingDeployments({ fullName, runId }: { fullName: string; runId: number }) {
  const { t } = useTranslation();
  const trpc = getForgeHost().useForgeApi();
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
              <span className="ms-2 text-xs text-muted-foreground">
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
>>>>>>>> origin/agent/strangler-database:plugins/forge/components/github/actions/part-01.tsx
