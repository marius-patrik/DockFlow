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
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { toast } from '@/components/ui/toast';
import type { GitHubRoute } from '@/lib/github-route';
import { useTRPC } from '@/lib/trpc';
import { relativeTime, selectClassName, useInvalidateGitHub } from './shared';

/**
 * Pull-request merge readiness card + expandable check rows (parity
 * slice 15, docs/parity/github.md §6): mergeability guidance, update
 * branch, auto-merge, merge queue, CODEOWNERS + required-review state,
 * linked closing issues, and check output/annotations with re-run.
 * All data and actions go through integrations.github* procedures.
 */

type MergeMethod = 'MERGE' | 'SQUASH' | 'REBASE';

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
  const trpc = useTRPC();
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
        toast.add({ title: data.message || 'Branch update started' });
        invalidate();
      },
      onError: onError('Could not update branch'),
    }),
  );
  const setAutoMerge = useMutation(
    trpc.integrations.githubSetPullRequestAutoMerge.mutationOptions({
      onSuccess: (data) => {
        toast.add({
          title: data.enabled ? 'Auto-merge enabled' : 'Auto-merge disabled',
        });
        invalidate();
      },
      onError: onError('Could not change auto-merge'),
    }),
  );
  const setQueue = useMutation(
    trpc.integrations.githubSetPullRequestMergeQueue.mutationOptions({
      onSuccess: (data) => {
        toast.add({
          title: data.enqueued
            ? `Added to merge queue${data.position ? ` at position ${data.position}` : ''}`
            : 'Removed from merge queue',
        });
        invalidate();
      },
      onError: onError('Could not change merge queue'),
    }),
  );

  if (readiness.isPending) return <Skeleton className="h-24 w-auto" />;
  if (readiness.isError) {
    return (
      <p className="rounded-md border border-border bg-muted/40 px-3 py-2 text-sm text-muted-foreground">
        Merge readiness unavailable: {readiness.error.message}
      </p>
    );
  }
  const data = readiness.data;
  const guidance = data.guidance;
  const open = data.state === 'open' && !data.merged;
  const busy = updateBranch.isPending || setAutoMerge.isPending || setQueue.isPending;

  return (
    <section
      aria-label="Merge readiness"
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
            {data.behindBy} commit{data.behindBy === 1 ? '' : 's'} behind {data.baseRef}
          </Badge>
        ) : null}
        {data.reviewDecision ? (
          <Badge variant="outline">
            reviews: {data.reviewDecision.toLowerCase().replaceAll('_', ' ')}
          </Badge>
        ) : null}
        {data.autoMerge ? (
          <Badge variant="outline">
            auto-merge {data.autoMerge.mergeMethod.toLowerCase()}
            {data.autoMerge.enabledBy ? ` by ${data.autoMerge.enabledBy}` : ''}
          </Badge>
        ) : null}
        {data.mergeQueue ? (
          <Badge variant="outline">
            merge queue #{data.mergeQueue.position} · {data.mergeQueue.state.toLowerCase()}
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
              <RefreshCw className="size-3.5" /> Update branch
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
              <GitMerge className="size-3.5" /> Disable auto-merge
            </Button>
          ) : (
            <span className="flex items-center gap-1.5">
              <select
                aria-label="Auto-merge method"
                className={selectClassName}
                value={autoMergeMethod}
                onChange={(event) => setAutoMergeMethod(event.target.value as MergeMethod)}
              >
                <option value="MERGE">Merge commit</option>
                <option value="SQUASH">Squash</option>
                <option value="REBASE">Rebase</option>
              </select>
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
                <GitMerge className="size-3.5" /> Enable auto-merge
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
            {data.mergeQueue ? 'Remove from merge queue' : 'Add to merge queue'}
          </Button>
        </div>
      ) : null}

      <div className="grid gap-1 text-xs text-muted-foreground">
        <span className="flex flex-wrap items-center gap-1.5">
          <ShieldCheck className="size-3.5" />
          {data.reviews.requiredApprovals === null
            ? 'No required-approval rule reported for the base branch'
            : `${data.reviews.approvals.length}/${data.reviews.requiredApprovals} required approvals${
                data.reviews.approvalsMet ? ' (met)' : ''
              }`}
          {data.reviews.changesRequested.length
            ? ` · changes requested by ${data.reviews.changesRequested.join(', ')}`
            : ''}
          {data.reviews.requestedReviewers.length
            ? ` · awaiting ${data.reviews.requestedReviewers.join(', ')}`
            : ''}
          {data.reviews.requestedTeams.length
            ? ` · teams ${data.reviews.requestedTeams.join(', ')}`
            : ''}
        </span>
        {data.protection?.requiredStatusChecks.length ? (
          <span>
            Required checks: {data.protection.requiredStatusChecks.join(', ')}
            {data.protection.strictStatusChecks ? ' (branch must be up to date)' : ''}
          </span>
        ) : null}
        <span className="flex flex-wrap items-center gap-1.5">
          <Users className="size-3.5" />
          {data.codeowners.path
            ? data.codeowners.owners.length
              ? `Code owners (${data.codeowners.path}): ${data.codeowners.owners.join(', ')}`
              : `No CODEOWNERS rule matches the changed files (${data.codeowners.path})`
            : 'No CODEOWNERS file in this repository'}
          {data.reviews.requireCodeOwnerReviews
            ? data.reviews.codeOwnersAwaitingApproval.length
              ? ` · code-owner approval required, awaiting ${data.reviews.codeOwnersAwaitingApproval.join(', ')}`
              : ' · code-owner approval required and satisfied'
            : ''}
          {data.codeowners.unownedCount
            ? ` · ${data.codeowners.unownedCount} changed file${data.codeowners.unownedCount === 1 ? '' : 's'} without owners`
            : ''}
        </span>
        {data.linkedIssues.length ? (
          <span className="flex flex-wrap items-center gap-1.5">
            <Link2 className="size-3.5" /> Closes
            {data.linkedIssues.map((issue) => (
              <button
                key={`${issue.owner}/${issue.repo}#${issue.number}`}
                type="button"
                className="rounded bg-muted px-1.5 py-0.5 font-mono text-[11px] hover:bg-accent"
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
              </button>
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
  const trpc = useTRPC();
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
              ? 'Check re-requested'
              : data.scope === 'workflow'
                ? 'Workflow re-run started'
                : 'Failed jobs re-run started',
        });
        invalidate();
      },
      onError: (error) => toast.add({ title: 'Could not re-run', description: error.message }),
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
        <button
          type="button"
          aria-expanded={expanded}
          className="flex min-w-0 items-center gap-1 text-left hover:underline"
          onClick={() => setExpanded((current) => !current)}
        >
          {expanded ? (
            <ChevronDown className="size-3.5 shrink-0" />
          ) : (
            <ChevronRight className="size-3.5 shrink-0" />
          )}
          <span className="min-w-0 truncate">{check.name}</span>
        </button>
        <span className="ml-auto flex shrink-0 items-center gap-1.5">
          {check.completedAt ? (
            <span className="text-xs text-muted-foreground">{relativeTime(check.completedAt)}</span>
          ) : null}
          <Badge variant="outline">{check.conclusion ?? check.status}</Badge>
        </span>
      </div>
      {expanded ? (
        detail.isPending ? (
          <Skeleton className="h-16 w-auto" />
        ) : detail.isError ? (
          <p className="text-xs text-muted-foreground">
            Check detail unavailable: {detail.error.message}
          </p>
        ) : (
          <div className="grid gap-2 text-xs">
            <span className="text-muted-foreground">
              {detail.data.appName ? `${detail.data.appName} · ` : ''}
              {detail.data.output.annotationsCount} annotation
              {detail.data.output.annotationsCount === 1 ? '' : 's'}
              {detail.data.annotationSummary.failure
                ? ` (${detail.data.annotationSummary.failure} failure${detail.data.annotationSummary.failure === 1 ? '' : 's'})`
                : ''}
            </span>
            {detail.data.output.title ? (
              <p className="font-medium">{detail.data.output.title}</p>
            ) : null}
            {detail.data.output.summary ? (
              <pre className="max-h-48 overflow-auto whitespace-pre-wrap rounded bg-muted/40 px-2 py-1.5 font-mono text-[11px]">
                {detail.data.output.summary}
              </pre>
            ) : null}
            {detail.data.output.text ? (
              <pre className="max-h-64 overflow-auto whitespace-pre-wrap rounded bg-muted/40 px-2 py-1.5 font-mono text-[11px]">
                {detail.data.output.text}
              </pre>
            ) : null}
            {detail.data.annotations.map((annotation) => (
              <div
                key={`${annotation.path}:${annotation.startLine}:${annotation.endLine}:${annotation.title ?? ''}:${annotation.message}`}
                className="grid gap-0.5 rounded bg-muted/40 px-2 py-1.5"
              >
                <span className="flex flex-wrap items-center gap-1.5">
                  <Badge variant="outline">{annotation.annotationLevel ?? 'notice'}</Badge>
                  <span className="font-mono text-[11px]">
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
                <RefreshCw className="size-3.5" /> Re-request check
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
                    <RefreshCw className="size-3.5" /> Re-run workflow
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
                      <RefreshCw className="size-3.5" /> Re-run failed jobs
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
