import { ChoiceSelect } from '@dockflow/lib/components/choice-select';
import { Badge } from '@dockflow/lib/components/ui/badge';
import { Button } from '@dockflow/lib/components/ui/button';
import { Skeleton } from '@dockflow/lib/components/ui/skeleton';
import { toast } from '@dockflow/lib/components/ui/toast';
import { useMutation, useQuery } from '@tanstack/react-query';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  GitMerge,
  Link2,
  LoaderCircle,
  RefreshCw,
  ShieldCheck,
  Users,
  XCircle,
} from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { GitHubRoute } from '../../functions/github-route';
import { getForgeHost } from '../forge-host/get-forge-host';
import { relativeTime, selectClassName, useInvalidateGitHub } from './shared';

/**
 * Pull-request merge readiness card + expandable check rows (parity
 * slice 15, .agents/requirements/github.md §6): mergeability guidance, update
 * branch, auto-merge, merge queue, CODEOWNERS + required-review state,
 * linked closing issues, and check output/annotations with re-run.
 * All data and actions go through integrations.github* procedures.
 */

export type MergeMethod = 'MERGE' | 'SQUASH' | 'REBASE';

export type Translate = ReturnType<typeof useTranslation>['t'];

/** Localise a GitHub enum value; unknown values pass through raw. */
function enumLabel(t: Translate, prefix: string, value: string, known: Record<string, string>) {
  const key = known[value];
  return key ? t(`repository.readiness.${prefix}${key}`) : value.toLowerCase().replaceAll('_', ' ');
}

export function reviewDecisionLabel(t: Translate, value: string) {
  return enumLabel(t, 'decision', value, {
    APPROVED: 'Approved',
    CHANGES_REQUESTED: 'ChangesRequested',
    REVIEW_REQUIRED: 'ReviewRequired',
  });
}

export function mergeMethodLabel(t: Translate, value: string) {
  return enumLabel(t, 'method', value, { MERGE: 'Merge', SQUASH: 'Squash', REBASE: 'Rebase' });
}

export function mergeQueueStateLabel(t: Translate, value: string) {
  return enumLabel(t, 'queue', value, {
    AWAITING_CHECKS: 'AwaitingChecks',
    LOCKED: 'Locked',
    MERGEABLE: 'Mergeable',
    QUEUED: 'Queued',
    UNMERGEABLE: 'Unmergeable',
  });
}

export function checkStateLabel(t: Translate, value: string) {
  return enumLabel(t, 'state', value, {
    success: 'Success',
    failure: 'Failure',
    cancelled: 'Cancelled',
    skipped: 'Skipped',
    timed_out: 'TimedOut',
    action_required: 'ActionRequired',
    neutral: 'Neutral',
    stale: 'Stale',
    startup_failure: 'StartupFailure',
    queued: 'Queued',
    in_progress: 'InProgress',
    completed: 'Completed',
    waiting: 'Waiting',
    pending: 'Pending',
    requested: 'Requested',
  });
}

export function annotationLevelLabel(t: Translate, value: string) {
  return enumLabel(t, 'level', value, {
    notice: 'Notice',
    warning: 'Warning',
    failure: 'Failure',
  });
}

export function MergeReadiness({
  owner,
  repo,
  number,
  navigate,
}: {
  owner: string;
  repo: string;
  number: number;
  navigate: (route: GitHubRoute) => void;
}) {
  const { t } = useTranslation();
  const trpc = getForgeHost().useForgeApi();
  const invalidate = useInvalidateGitHub();
  const [autoMergeMethod, setAutoMergeMethod] = useState<MergeMethod>('MERGE');
  const readiness = useQuery(
    trpc.integrations.githubPullRequestReadiness.queryOptions({ owner, repo, number }),
  );
  const onError = (title: string) => (error: { message: string }) =>
    toast.add({ title, description: error.message });
  const updateBranch = useMutation(
    trpc.integrations.githubUpdatePullRequestBranch.mutationOptions({
      onSuccess: (data) => {
        toast.add({ title: data.message || t('repository.readiness.branchUpdateStarted') });
        invalidate();
      },
      onError: onError(t('repository.readiness.couldNotUpdateBranch')),
    }),
  );
  const setAutoMerge = useMutation(
    trpc.integrations.githubSetPullRequestAutoMerge.mutationOptions({
      onSuccess: (data) => {
        toast.add({
          title: data.enabled
            ? t('repository.readiness.autoMergeEnabled')
            : t('repository.readiness.autoMergeDisabled'),
        });
        invalidate();
      },
      onError: onError(t('repository.readiness.couldNotChangeAutoMerge')),
    }),
  );
  const setQueue = useMutation(
    trpc.integrations.githubSetPullRequestMergeQueue.mutationOptions({
      onSuccess: (data) => {
        toast.add({
          title: data.enqueued
            ? data.position
              ? t('repository.readiness.addedToQueuePosition', { position: data.position })
              : t('repository.readiness.addedToQueue')
            : t('repository.readiness.removedFromQueue'),
        });
        invalidate();
      },
      onError: onError(t('repository.readiness.couldNotChangeQueue')),
    }),
  );

  if (readiness.isPending) return <Skeleton className="h-24 w-auto" />;
  if (readiness.isError) {
    return (
      <p className="rounded-md border border-border bg-muted/40 px-3 py-2 text-sm text-muted-foreground">
        {t('repository.readiness.unavailable', { message: readiness.error.message })}
      </p>
    );
  }
  const data = readiness.data;
  const guidance = data.guidance;
  const open = data.state === 'open' && !data.merged;
  const busy = updateBranch.isPending || setAutoMerge.isPending || setQueue.isPending;

  return (
    <section
      aria-label={t('repository.readiness.ariaLabel')}
      className="grid gap-2 rounded-md border border-border px-3 py-2"
    >
      <div className="flex flex-wrap items-center gap-2 text-sm">
        {guidance.canMerge ? (
          <CheckCircle2 className="size-4 text-success" />
        ) : guidance.state === 'dirty' || guidance.state === 'blocked' ? (
          <XCircle className="size-4 text-destructive" />
        ) : (
          <AlertTriangle className="size-4 text-warning" />
        )}
        <span className="font-medium">{guidance.label}</span>
        {data.behindBy !== null && data.behindBy > 0 ? (
          <Badge variant="outline">
            {data.behindBy === 1
              ? t('repository.readiness.behindOne', { baseRef: data.baseRef })
              : t('repository.readiness.behindMany', {
                  count: data.behindBy,
                  baseRef: data.baseRef,
                })}
          </Badge>
        ) : null}
        {data.reviewDecision ? (
          <Badge variant="outline">
            {t('repository.readiness.reviews', {
              decision: reviewDecisionLabel(t, data.reviewDecision),
            })}
          </Badge>
        ) : null}
        {data.autoMerge ? (
          <Badge variant="outline">
            {data.autoMerge.enabledBy
              ? t('repository.readiness.autoMergeBy', {
                  method: mergeMethodLabel(t, data.autoMerge.mergeMethod),
                  login: data.autoMerge.enabledBy,
                })
              : t('repository.readiness.autoMergeBadge', {
                  method: mergeMethodLabel(t, data.autoMerge.mergeMethod),
                })}
          </Badge>
        ) : null}
        {data.mergeQueue ? (
          <Badge variant="outline">
            {t('repository.readiness.mergeQueueBadge', {
              position: data.mergeQueue.position,
              state: mergeQueueStateLabel(t, data.mergeQueue.state),
            })}
          </Badge>
        ) : null}
      </div>
      <p className="text-xs text-muted-foreground">{guidance.guidance}</p>

      {open ? (
        <div className="flex flex-wrap items-center gap-1.5">
          {guidance.canUpdateBranch ? (
            <Button
              size="sm"
              variant="outline"
              className="h-7"
              disabled={busy}
              onClick={() =>
                updateBranch.mutate({ owner, repo, number, expectedHeadSha: data.headSha })
              }
            >
              <RefreshCw className="size-3.5" /> {t('repository.readiness.updateBranch')}
            </Button>
          ) : null}
          {data.autoMerge ? (
            <Button
              size="sm"
              variant="outline"
              className="h-7"
              disabled={busy}
              onClick={() => setAutoMerge.mutate({ owner, repo, number, enabled: false })}
            >
              <GitMerge className="size-3.5" /> {t('repository.readiness.disableAutoMerge')}
            </Button>
          ) : (
            <span className="flex items-center gap-1.5">
              <ChoiceSelect
                aria-label={t('repository.readiness.autoMergeMethod')}
                className={selectClassName}
                value={autoMergeMethod}
                onValueChange={(event) => setAutoMergeMethod(event as MergeMethod)}
              >
                <option value="MERGE">{t('repository.readiness.mergeCommit')}</option>
                <option value="SQUASH">{t('repository.readiness.squash')}</option>
                <option value="REBASE">{t('repository.readiness.rebase')}</option>
              </ChoiceSelect>
              <Button
                size="sm"
                variant="outline"
                className="h-7"
                disabled={busy || data.draft}
                onClick={() =>
                  setAutoMerge.mutate({
                    owner,
                    repo,
                    number,
                    enabled: true,
                    mergeMethod: autoMergeMethod,
                  })
                }
              >
                <GitMerge className="size-3.5" /> {t('repository.readiness.enableAutoMerge')}
              </Button>
            </span>
          )}
          <Button
            size="sm"
            variant="outline"
            className="h-7"
            disabled={busy || data.draft}
            onClick={() =>
              setQueue.mutate({ owner, repo, number, enqueued: data.mergeQueue === null })
            }
          >
            {data.mergeQueue
              ? t('repository.readiness.removeFromQueue')
              : t('repository.readiness.addToQueue')}
          </Button>
        </div>
      ) : null}

      <div className="grid gap-1 text-xs text-muted-foreground">
        <span className="flex flex-wrap items-center gap-1.5">
          <ShieldCheck className="size-3.5" />
          {data.reviews.requiredApprovals === null
            ? t('repository.readiness.noRequiredApprovals')
            : t(
                data.reviews.approvalsMet
                  ? 'repository.readiness.requiredApprovalsMet'
                  : 'repository.readiness.requiredApprovals',
                {
                  done: data.reviews.approvals.length,
                  required: data.reviews.requiredApprovals,
                },
              )}
          {data.reviews.changesRequested.length
            ? ` · ${t('repository.readiness.changesRequestedBy', {
                users: data.reviews.changesRequested.join(', '),
              })}`
            : ''}
          {data.reviews.requestedReviewers.length
            ? ` · ${t('repository.readiness.awaiting', {
                users: data.reviews.requestedReviewers.join(', '),
              })}`
            : ''}
          {data.reviews.requestedTeams.length
            ? ` · ${t('repository.readiness.teams', {
                teams: data.reviews.requestedTeams.join(', '),
              })}`
            : ''}
        </span>
        {data.protection?.requiredStatusChecks.length ? (
          <span>
            {t('repository.readiness.requiredChecks', {
              checks: data.protection.requiredStatusChecks.join(', '),
            })}
            {data.protection.strictStatusChecks ? ` ${t('repository.readiness.strictNote')}` : ''}
          </span>
        ) : null}
        <span className="flex flex-wrap items-center gap-1.5">
          <Users className="size-3.5" />
          {data.codeowners.path
            ? data.codeowners.owners.length
              ? t('repository.readiness.codeOwners', {
                  path: data.codeowners.path,
                  owners: data.codeowners.owners.join(', '),
                })
              : t('repository.readiness.noCodeownersMatch', { path: data.codeowners.path })
            : t('repository.readiness.noCodeownersFile')}
          {data.reviews.requireCodeOwnerReviews
            ? data.reviews.codeOwnersAwaitingApproval.length
              ? ` · ${t('repository.readiness.codeOwnerAwaiting', {
                  users: data.reviews.codeOwnersAwaitingApproval.join(', '),
                })}`
              : ` · ${t('repository.readiness.codeOwnerSatisfied')}`
            : ''}
          {data.codeowners.unownedCount
            ? ` · ${
                data.codeowners.unownedCount === 1
                  ? t('repository.readiness.unownedOne')
                  : t('repository.readiness.unownedMany', { count: data.codeowners.unownedCount })
              }`
            : ''}
        </span>
        {data.linkedIssues.length ? (
          <span className="flex flex-wrap items-center gap-1.5">
            <Link2 className="size-3.5" /> {t('repository.readiness.closes')}
            {data.linkedIssues.map((issue) => (
              <Button
                variant="secondary"
                size="default"
                key={`${issue.owner}/${issue.repo}#${issue.number}`}
                type="button"
                className="rounded bg-muted px-1.5 py-0.5 font-mono text-caption hover:bg-accent"
                onClick={() =>
                  navigate({
                    kind: 'issue',
                    repo: `${issue.owner}/${issue.repo}`,
                    number: issue.number,
                  })
                }
              >
                {issue.owner}/{issue.repo}#{issue.number}
                {issue.title ? ` ${issue.title}` : ''}
                {issue.state ? ` (${issue.state.toLowerCase()})` : ''}
              </Button>
            ))}
          </span>
        ) : null}
      </div>
    </section>
  );
}

export function CheckRow({
  owner,
  repo,
  check,
}: {
  owner: string;
  repo: string;
  check: {
    id: number;
    name: string;
    status: string;
    conclusion: string | null;
    startedAt: string | null;
    completedAt: string | null;
  };
}) {
  const { t } = useTranslation();
  const trpc = getForgeHost().useForgeApi();
  const invalidate = useInvalidateGitHub();
  const [expanded, setExpanded] = useState(false);
  const detail = useQuery(
    trpc.integrations.githubCheckDetail.queryOptions(
      { owner, repo, checkRunId: check.id },
      { enabled: expanded },
    ),
  );
  const rerun = useMutation(
    trpc.integrations.githubRerunCheck.mutationOptions({
      onSuccess: (data) => {
        toast.add({
          title:
            data.scope === 'check'
              ? t('repository.readiness.checkRerequested')
              : data.scope === 'workflow'
                ? t('repository.readiness.workflowRerun')
                : t('repository.readiness.failedJobsRerun'),
        });
        invalidate();
      },
      onError: (error) =>
        toast.add({ title: t('repository.readiness.couldNotRerun'), description: error.message }),
    }),
  );
  const failed = check.status === 'completed' && check.conclusion !== 'success';

  return (
    <div className="grid gap-1 rounded-md border border-border px-2 py-1.5">
      <div className="flex items-center gap-2 text-sm">
        {check.status !== 'completed' ? (
          <LoaderCircle className="size-4 shrink-0 animate-spin text-warning" />
        ) : check.conclusion === 'success' ? (
          <CheckCircle2 className="size-4 shrink-0 text-success" />
        ) : (
          <XCircle className="size-4 shrink-0 text-destructive" />
        )}
        <Button
          variant="plain"
          size="none"
          type="button"
          aria-expanded={expanded}
          className="flex min-w-0 items-center gap-1 text-start hover:underline"
          onClick={() => setExpanded((current) => !current)}
        >
          {expanded ? (
            <ChevronDown className="size-3.5 shrink-0" />
          ) : (
            <ChevronRight className="size-3.5 shrink-0 rtl:-scale-x-100" />
          )}
          <span className="min-w-0 truncate">{check.name}</span>
        </Button>
        <span className="ms-auto flex shrink-0 items-center gap-1.5">
          {check.completedAt ? (
            <span className="text-xs text-muted-foreground">{relativeTime(check.completedAt)}</span>
          ) : null}
          <Badge variant="outline">{checkStateLabel(t, check.conclusion ?? check.status)}</Badge>
        </span>
      </div>
      {expanded ? (
        detail.isPending ? (
          <Skeleton className="h-16 w-auto" />
        ) : detail.isError ? (
          <p className="text-xs text-muted-foreground">
            {t('repository.readiness.checkDetailUnavailable', { message: detail.error.message })}
          </p>
        ) : (
          <div className="grid gap-2 text-xs">
            <span className="text-muted-foreground">
              {detail.data.appName ? `${detail.data.appName} · ` : ''}
              {detail.data.output.annotationsCount === 1
                ? t('repository.readiness.annotationsOne')
                : t('repository.readiness.annotationsMany', {
                    count: detail.data.output.annotationsCount,
                  })}
              {detail.data.annotationSummary.failure
                ? ` ${
                    detail.data.annotationSummary.failure === 1
                      ? t('repository.readiness.failuresOne')
                      : t('repository.readiness.failuresMany', {
                          count: detail.data.annotationSummary.failure,
                        })
                  }`
                : ''}
            </span>
            {detail.data.output.title ? (
              <p className="font-medium">{detail.data.output.title}</p>
            ) : null}
            {detail.data.output.summary ? (
              <pre className="max-h-48 overflow-auto whitespace-pre-wrap rounded bg-muted/40 px-2 py-1.5 font-mono text-caption">
                {detail.data.output.summary}
              </pre>
            ) : null}
            {detail.data.output.text ? (
              <pre className="max-h-64 overflow-auto whitespace-pre-wrap rounded bg-muted/40 px-2 py-1.5 font-mono text-caption">
                {detail.data.output.text}
              </pre>
            ) : null}
            {detail.data.annotations.map((annotation) => (
              <div
                key={`${annotation.path}:${annotation.startLine}:${annotation.endLine}:${annotation.title ?? ''}:${annotation.message}`}
                className="grid gap-0.5 rounded bg-muted/40 px-2 py-1.5"
              >
                <span className="flex flex-wrap items-center gap-1.5">
                  <Badge variant="outline">
                    {annotationLevelLabel(t, annotation.annotationLevel ?? 'notice')}
                  </Badge>
                  <span className="font-mono text-caption">
                    {annotation.path}:{annotation.startLine}
                    {annotation.endLine !== annotation.startLine ? `-${annotation.endLine}` : ''}
                  </span>
                  {annotation.title ? (
                    <span className="font-medium">{annotation.title}</span>
                  ) : null}
                </span>
                <span className="whitespace-pre-wrap">{annotation.message}</span>
              </div>
            ))}
            <span className="flex flex-wrap gap-1.5">
              <Button
                size="sm"
                variant="outline"
                className="h-7"
                disabled={rerun.isPending}
                onClick={() => rerun.mutate({ owner, repo, checkRunId: check.id, scope: 'check' })}
              >
                <RefreshCw className="size-3.5" /> {t('repository.readiness.rerequestCheck')}
              </Button>
              {detail.data.actionsRunId !== null ? (
                <>
                  <Button
                    size="sm"
                    variant="outline"
                    className="h-7"
                    disabled={rerun.isPending}
                    onClick={() =>
                      rerun.mutate({ owner, repo, checkRunId: check.id, scope: 'workflow' })
                    }
                  >
                    <RefreshCw className="size-3.5" /> {t('repository.readiness.rerunWorkflow')}
                  </Button>
                  {failed ? (
                    <Button
                      size="sm"
                      variant="outline"
                      className="h-7"
                      disabled={rerun.isPending}
                      onClick={() =>
                        rerun.mutate({ owner, repo, checkRunId: check.id, scope: 'failed-jobs' })
                      }
                    >
                      <RefreshCw className="size-3.5" /> {t('repository.readiness.rerunFailedJobs')}
                    </Button>
                  ) : null}
                </>
              ) : null}
            </span>
          </div>
        )
      ) : null}
    </div>
  );
}
