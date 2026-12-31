import { ChoiceSelect } from '@dockflow/lib/components/choice-select';
import { Badge } from '@dockflow/lib/components/ui/badge';
import { Button } from '@dockflow/lib/components/ui/button';
import { Skeleton } from '@dockflow/lib/components/ui/skeleton';
import { toast } from '@dockflow/lib/components/ui/toast';
import type { GitHubRoute } from '@dockflow/lib/github-route';
import { useTRPC } from '@dockflow/lib/trpc';
import { useMutation, useQuery } from '@tanstack/react-query';
import {
  AlertTriangle,
  CheckCircle2,
  GitMerge,
  Link2,
  RefreshCw,
  ShieldCheck,
  Users,
  XCircle,
} from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { mergeMethodLabel } from './merge-method-label';
import { mergeQueueStateLabel } from './merge-queue-state-label';
import type { MergeMethod } from './pr-readiness';
import { reviewDecisionLabel } from './review-decision-label';
import { selectClassName } from './shared';
import { useInvalidateGitHub } from './use-invalidate-git-hub';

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
