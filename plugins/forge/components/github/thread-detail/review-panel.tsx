<<<<<<<< HEAD:plugins/forge/components/github/thread-detail/review-panel.tsx
import { useMutation } from '@tanstack/react-query';
import { Check, Trash2, UserPlus, X } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { focusFormField } from '@/components/focus-form-field';
import { FormErrorSummary } from '@/components/form-error-summary';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { toast } from '@/components/ui/toast';
import { useTRPC } from '@/lib/trpc';
import { githubErrorToast } from '../github-error-toast';
import { selectClassName } from '../shared';
import { useInvalidateGitHub } from '../use-invalidate-git-hub';
import { ReviewComments } from './review-comments';
import type { QueuedReviewComment, ReviewEvent } from './thread-detail-types';
========
/** Part 2 of 2 — split from ../thread-detail.tsx; entry re-exports all parts. */

import { fireAndForget } from '@dockflow/lib/caught-error/fire-and-forget';
import { FormErrorSummary, focusFormField } from '@dockflow/lib/components/FormErrorSummary';
import { PanelError } from '@dockflow/lib/components/PanelStates';
import { Badge } from '@dockflow/lib/components/ui/badge';
import { Button } from '@dockflow/lib/components/ui/button';
import { Input } from '@dockflow/lib/components/ui/input';
import { ScrollArea } from '@dockflow/lib/components/ui/scroll-area';
import { Skeleton } from '@dockflow/lib/components/ui/skeleton';
import { Textarea } from '@dockflow/lib/components/ui/textarea';
import { toast } from '@dockflow/lib/components/ui/toast';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { cn } from 'cn';
import { Check, GitMerge, GitPullRequest, Trash2, UserPlus, X } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { GitHubRoute } from '../../../functions/github-route';
import { getForgeHost } from '../../forge-host/get-forge-host';
import { CommentMinimize } from '../comment-minimize';
import { PrFiles } from '../pr-files';
import { CheckRow, MergeReadiness } from '../pr-readiness';
import {
  CommentCard,
  CommentComposer,
  githubErrorToast,
  LabelChips,
  relativeTime,
  StateBadge,
  selectClassName,
  splitRepo,
  UserChip,
  useInvalidateGitHub,
} from '../shared';
import { CommentTools, EditThread, ThreadMeta } from '../thread-meta';
import type { QueuedReviewComment, ReviewEvent } from './part-01';
import { BackBar, InlineCommentForm, ReviewComments, useComment } from './part-01';
>>>>>>>> origin/agent/strangler-database:plugins/forge/components/github/thread-detail/part-02.tsx
import { validateReviewSubmission } from './validate-review-submission';

export function ReviewPanel({
  owner,
  repo,
  number,
  queued,
  onQueuedChange,
  pendingReviewId,
  onPendingReviewChange,
}: {
  owner: string;
  repo: string;
  number: number;
  queued: QueuedReviewComment[];
  onQueuedChange: (queued: QueuedReviewComment[]) => void;
  pendingReviewId: number | null;
  onPendingReviewChange: (id: number | null) => void;
}) {
  const { t } = useTranslation();
  const trpc = getForgeHost().useForgeApi();
  const invalidate = useInvalidateGitHub();
  const [body, setBody] = useState('');
  const [bodyError, setBodyError] = useState<string>();
  const [reviewersError, setReviewersError] = useState<string>();
  const [reviewers, setReviewers] = useState('');
  const [pendingEvent, setPendingEvent] = useState<ReviewEvent>('COMMENT');
  const base = { owner, repo, number };

  const submitReview = useMutation(
    trpc.integrations.githubSubmitReview.mutationOptions({
      onSuccess: () => {
        toast.add({ title: t('repository.thread.reviewSubmitted') });
        setBody('');
        invalidate();
      },
      onError: githubErrorToast(t('repository.thread.couldNotSubmitReview')),
    }),
  );
  const requestReviewers = useMutation(
    trpc.integrations.githubRequestReviewers.mutationOptions({
      onSuccess: () => {
        toast.add({ title: t('repository.thread.reviewRequested') });
        setReviewers('');
        invalidate();
      },
      onError: githubErrorToast(t('repository.thread.couldNotRequestReviewers')),
    }),
  );
  const requestCopilot = useMutation(
    trpc.integrations.githubRequestCopilotReview.mutationOptions({
      onSuccess: () => {
        toast.add({ title: t('repository.thread.copilotReviewRequested') });
        invalidate();
      },
      onError: githubErrorToast(t('repository.thread.couldNotRequestCopilot')),
    }),
  );
  const createPending = useMutation(
    trpc.integrations.githubCreatePendingReview.mutationOptions({
      onSuccess: (data) => {
        toast.add({ title: t('repository.thread.pendingStarted') });
        onPendingReviewChange(data.id);
        onQueuedChange([]);
        invalidate();
      },
      onError: githubErrorToast(t('repository.thread.couldNotStartPending')),
    }),
  );
  const submitPending = useMutation(
    trpc.integrations.githubSubmitPendingReview.mutationOptions({
      onSuccess: () => {
        toast.add({ title: t('repository.thread.pendingSubmitted') });
        onPendingReviewChange(null);
        setBody('');
        invalidate();
      },
      onError: githubErrorToast(t('repository.thread.couldNotSubmitPending')),
    }),
  );
  const deletePending = useMutation(
    trpc.integrations.githubDeletePendingReview.mutationOptions({
      onSuccess: () => {
        toast.add({ title: t('repository.thread.pendingDiscarded') });
        onPendingReviewChange(null);
        invalidate();
      },
      onError: githubErrorToast(t('repository.thread.couldNotDiscardPending')),
    }),
  );

  const parsedReviewers = reviewers
    .split(',')
    .map((entry) => entry.trim())
    .filter(Boolean);
  const userReviewers = parsedReviewers.filter((entry) => !entry.startsWith('team:'));
  const teamReviewers = parsedReviewers
    .filter((entry) => entry.startsWith('team:'))
    .map((entry) => entry.slice('team:'.length).trim())
    .filter(Boolean);
  const reviewPending =
    submitReview.isPending || createPending.isPending || submitPending.isPending;
  const bodyFieldId = `review-summary-${owner}-${repo}-${number}`;
  const reviewersFieldId = `reviewers-${owner}-${repo}-${number}`;
  const requireBody = (event: ReviewEvent) => {
    const errors = validateReviewSubmission({
      event,
      body,
      fieldId: bodyFieldId,
      label: t('repository.thread.reviewSummary'),
      message: t('repository.thread.reviewBodyRequired'),
    });
    setBodyError(errors[0]?.message);
    if (errors.length) focusFormField(bodyFieldId);
    return errors.length === 0;
  };
  const submitReviewWith = (event: ReviewEvent) => {
    if (requireBody(event)) submitReview.mutate({ ...base, event, body: body.trim() });
  };
  const submitPendingWith = () => {
    if (pendingReviewId !== null && requireBody(pendingEvent))
      submitPending.mutate({
        ...base,
        reviewId: pendingReviewId,
        event: pendingEvent,
        body: body.trim(),
      });
  };
  const requestReviewersWith = () => {
    if (parsedReviewers.length === 0) {
      setReviewersError(t('repository.thread.reviewersRequired'));
      focusFormField(reviewersFieldId);
      return;
    }
    setReviewersError(undefined);
    requestReviewers.mutate({ ...base, reviewers: userReviewers, teamReviewers });
  };
  const formErrors = [
    ...(bodyError
      ? [{ fieldId: bodyFieldId, label: t('repository.thread.reviewSummary'), message: bodyError }]
      : []),
    ...(reviewersError
      ? [
          {
            fieldId: reviewersFieldId,
            label: t('repository.thread.reviewersToRequest'),
            message: reviewersError,
          },
        ]
      : []),
  ];

  return (
    <section
      aria-label={t('repository.thread.review')}
      className="grid gap-2 rounded-md border border-border p-3"
    >
      <h3 className="text-sm font-medium">{t('repository.thread.review')}</h3>
      <FormErrorSummary errors={formErrors} />
      <div className="grid gap-1">
        <label htmlFor={bodyFieldId} className="text-xs text-muted-foreground">
          {t('repository.thread.reviewSummary')}
        </label>
        <Textarea
          id={bodyFieldId}
          value={body}
          onChange={(event) => {
            setBody(event.target.value);
            if (event.target.value.trim()) setBodyError(undefined);
          }}
          placeholder={t('repository.thread.reviewSummaryPlaceholder')}
          aria-invalid={bodyError ? true : undefined}
          aria-describedby={bodyError ? `${bodyFieldId}-error` : undefined}
          rows={3}
          className="min-w-0"
        />
        {bodyError ? (
          <p id={`${bodyFieldId}-error`} className="text-xs text-destructive">
            {bodyError}
          </p>
        ) : null}
      </div>
      <span className="flex flex-wrap items-center gap-1.5">
        <Button
          size="sm"
          variant="outline"
          className="h-7"
          disabled={reviewPending}
          onClick={() => submitReviewWith('COMMENT')}
        >
          {t('repository.comment')}
        </Button>
        <Button
          size="sm"
          className="h-7"
          disabled={reviewPending}
          onClick={() => submitReviewWith('APPROVE')}
        >
          <Check className="size-3.5" /> {t('repository.thread.approve')}
        </Button>
        <Button
          size="sm"
          variant="destructive"
          className="h-7"
          disabled={reviewPending}
          onClick={() => submitReviewWith('REQUEST_CHANGES')}
        >
          <X className="size-3.5" /> {t('repository.thread.requestChanges')}
        </Button>
      </span>

      <span className="flex flex-wrap items-center gap-1.5">
        <span className="grid min-w-0 flex-1 gap-1">
          <label htmlFor={reviewersFieldId} className="text-xs text-muted-foreground">
            {t('repository.thread.reviewersToRequest')}
          </label>
          <Input
            id={reviewersFieldId}
            value={reviewers}
            onChange={(event) => {
              setReviewers(event.target.value);
              if (event.target.value.trim()) setReviewersError(undefined);
            }}
            onKeyDown={(event) => {
              if (event.key === 'Enter') requestReviewersWith();
            }}
            placeholder={t('repository.thread.reviewersPlaceholder')}
            aria-invalid={reviewersError ? true : undefined}
            aria-describedby={reviewersError ? `${reviewersFieldId}-error` : undefined}
            className="h-7 min-w-0 text-xs"
          />
          {reviewersError ? (
            <span id={`${reviewersFieldId}-error`} className="text-xs text-destructive">
              {reviewersError}
            </span>
          ) : null}
        </span>
        <Button
          size="sm"
          variant="outline"
          className="h-7"
          disabled={requestReviewers.isPending}
          onClick={requestReviewersWith}
        >
          <UserPlus className="size-3.5" /> {t('repository.thread.requestReview')}
        </Button>
        <Button
          size="sm"
          variant="outline"
          className="h-7"
          disabled={requestCopilot.isPending}
          onClick={() => requestCopilot.mutate(base)}
        >
          <UserPlus className="size-3.5" /> {t('repository.thread.requestCopilotReview')}
        </Button>
      </span>

      <div className="grid gap-1.5 border-t border-border pt-2">
        <h4 className="text-xs font-medium text-muted-foreground">
          {t('repository.thread.pendingReview')}
        </h4>
        {pendingReviewId !== null ? (
          <>
            <p className="text-sm text-muted-foreground">{t('repository.thread.pendingOpen')}</p>
            <span className="flex flex-wrap items-center gap-1.5">
              <select
                aria-label={t('repository.thread.pendingEvent')}
                className={selectClassName}
                value={pendingEvent}
                onChange={(event) => setPendingEvent(event.target.value as ReviewEvent)}
              >
                <option value="COMMENT">{t('repository.comment')}</option>
                <option value="APPROVE">{t('repository.thread.approve')}</option>
                <option value="REQUEST_CHANGES">{t('repository.thread.requestChanges')}</option>
              </select>
              <Button
                size="sm"
                className="h-7"
                disabled={submitPending.isPending}
                onClick={submitPendingWith}
              >
                {t('repository.thread.submitPending')}
              </Button>
              <Button
                size="sm"
                variant="ghost"
                className="h-7 px-1.5 text-destructive"
                disabled={deletePending.isPending}
                onClick={() => deletePending.mutate({ ...base, reviewId: pendingReviewId })}
              >
                <Trash2 className="size-3.5" /> {t('repository.thread.discardPending')}
              </Button>
            </span>
          </>
        ) : queued.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t('repository.thread.queueInlineHint')}</p>
        ) : (
          <>
            {queued.map((comment) => (
              <span key={comment.key} className="flex min-w-0 items-center gap-2 text-sm">
                <span className="min-w-0 flex-1 truncate">
                  <span className="font-mono text-xs">
                    {comment.path}:{comment.line} ({comment.side.toLowerCase()})
                  </span>{' '}
                  {comment.body}
                </span>
                <Button
                  size="sm"
                  variant="ghost"
                  className="h-7 shrink-0 px-1.5 text-destructive"
                  aria-label={t('repository.thread.removeQueuedComment', {
                    path: comment.path,
                    line: comment.line,
                  })}
                  onClick={() => onQueuedChange(queued.filter((item) => item.key !== comment.key))}
                >
                  <Trash2 className="size-3.5" />
                </Button>
              </span>
            ))}
            <span>
              <Button
                size="sm"
                className="h-7"
                disabled={createPending.isPending}
                onClick={() =>
                  createPending.mutate({
                    ...base,
                    body: body.trim() || undefined,
                    comments: queued.map(({ path, line, side, body: text }) => ({
                      path,
                      line,
                      side,
                      body: text,
                    })),
                  })
                }
              >
                {createPending.isPending
                  ? t('repository.thread.starting')
                  : t('repository.thread.startPending', {
                      count: queued.length,
                      comments: t(
                        queued.length === 1
                          ? 'repository.thread.commentOne'
                          : 'repository.thread.commentMany',
                      ),
                    })}
              </Button>
            </span>
          </>
        )}
      </div>

      <div className="grid gap-2 border-t border-border pt-2">
        <h4 className="text-xs font-medium text-muted-foreground">
          {t('repository.thread.inlineReviewComments')}
        </h4>
        <ReviewComments owner={owner} repo={repo} number={number} />
      </div>
    </section>
  );
}
<<<<<<<< HEAD:plugins/forge/components/github/thread-detail/review-panel.tsx
========

export function PullDetail({
  fullName,
  number,
  navigate,
}: {
  fullName: string;
  number: number;
  navigate: (route: GitHubRoute) => void;
}) {
  const { t } = useTranslation();
  const trpc = getForgeHost().useForgeApi();
  const queryClient = useQueryClient();
  const { owner, repo } = splitRepo(fullName);
  const [mergeMethod, setMergeMethod] = useState<'merge' | 'squash' | 'rebase'>('merge');
  const [section, setSection] = useState<'conversation' | 'files' | 'checks'>('conversation');
  const [queued, setQueued] = useState<QueuedReviewComment[]>([]);
  const [pendingReviewId, setPendingReviewId] = useState<number | null>(null);
  const pull = useQuery(trpc.integrations.githubPullRequest.queryOptions({ owner, repo, number }));
  const comment = useComment();
  const merge = useMutation(
    trpc.integrations.githubMergePullRequest.mutationOptions({
      onSuccess: (data) => {
        toast.add({ title: data.merged ? t('repository.thread.pullMerged') : data.message });
        fireAndForget(
          'refresh GitHub queries after merging a pull request',
          queryClient.invalidateQueries(trpc.integrations.pathFilter()),
        );
      },
      onError: (error) =>
        toast.add({ title: t('repository.thread.couldNotMerge'), description: error.message }),
    }),
  );
  const update = useMutation(
    trpc.integrations.githubUpdateIssue.mutationOptions({
      onSuccess: () => void queryClient.invalidateQueries(trpc.integrations.pathFilter()),
      onError: (error) =>
        toast.add({ title: t('repository.thread.couldNotUpdatePull'), description: error.message }),
    }),
  );

  if (pull.isPending) return <Skeleton className="m-3 h-32 w-auto" />;
  if (pull.isError)
    return <PanelError title={t('repository.thread.couldNotLoadPull')} error={pull.error} />;
  const data = pull.data;
  const checksPassed = data.checks.filter((check) => check.conclusion === 'success').length;

  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col">
      <BackBar fullName={fullName} tab="pulls" navigate={navigate}>
        <StateBadge state={data.merged ? 'merged' : data.state} draft={data.draft} />
        {data.state === 'open' && !data.merged ? (
          <span className="ms-auto flex items-center gap-1.5">
            <select
              aria-label={t('repository.thread.mergeMethod')}
              className={selectClassName}
              value={mergeMethod}
              onChange={(event) => setMergeMethod(event.target.value as typeof mergeMethod)}
            >
              <option value="merge">{t('repository.thread.mergeCommit')}</option>
              <option value="squash">{t('repository.thread.squash')}</option>
              <option value="rebase">{t('repository.thread.rebase')}</option>
            </select>
            <Button
              size="sm"
              className="h-7"
              disabled={merge.isPending || data.draft || data.mergeable === false}
              onClick={() => merge.mutate({ owner, repo, number, method: mergeMethod })}
            >
              <GitMerge className="size-3.5" /> {t('repository.thread.merge')}
            </Button>
            <Button
              size="sm"
              variant="outline"
              className="h-7"
              disabled={update.isPending}
              onClick={() => update.mutate({ owner, repo, number, state: 'closed' })}
            >
              {t('repository.thread.close')}
            </Button>
          </span>
        ) : null}
      </BackBar>
      <div className="flex items-center gap-1 px-3 pt-2">
        {(
          [
            ['conversation', t('repository.thread.conversation')],
            ['files', t('repository.thread.filesCount', { count: data.changedFiles })],
            [
              'checks',
              t('repository.thread.checksCount', {
                passed: checksPassed,
                total: data.checks.length,
              }),
            ],
          ] as const
        ).map(([value, label]) => (
          <Button
            variant="secondary"
            size="sm"
            key={value}
            type="button"
            data-highlight-active={section === value || undefined}
            aria-pressed={section === value}
            onClick={() => setSection(value)}
            className={cn(
              'rounded-md px-2 py-1 text-xs hover:bg-accent',
              section === value ? 'font-medium' : 'text-muted-foreground',
            )}
          >
            {label}
          </Button>
        ))}
      </div>
      <ScrollArea className="min-h-0 min-w-0 flex-1">
        <div className="grid gap-3 px-3 py-3">
          <div className="grid gap-1">
            <h2 className="text-base font-semibold">
              {data.title} <span className="font-normal text-muted-foreground">#{data.number}</span>
            </h2>
            <span className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
              <GitPullRequest className="size-3.5" />
              <UserChip user={data.author} /> {data.headRef} → {data.baseRef} ·{' '}
              {t('repository.thread.commitsCount', { count: data.commits })} ·{' '}
              <span className="text-success">+{data.additions}</span>{' '}
              <span className="text-destructive">−{data.deletions}</span>
              <LabelChips labels={data.labels} />
              {data.requestedReviewers.length ? (
                <span className="flex items-center gap-1">
                  {t('repository.thread.reviewers')}
                  {data.requestedReviewers.map((reviewer) =>
                    reviewer ? <UserChip key={reviewer.login} user={reviewer} /> : null,
                  )}
                </span>
              ) : null}
            </span>
          </div>

          {section === 'conversation' ? (
            <>
              <EditThread
                owner={owner}
                repo={repo}
                number={number}
                kind="pull"
                title={data.title}
                body={data.body}
                state={data.state}
              />
              <MergeReadiness owner={owner} repo={repo} number={number} navigate={navigate} />
              <ThreadMeta
                owner={owner}
                repo={repo}
                number={number}
                kind="pull"
                labels={data.labels}
                assignees={data.assignees}
                milestoneTitle={data.milestone}
                locked={data.locked}
                draft={data.draft}
                merged={data.merged}
              />
              <CommentCard author={data.author} createdAt={data.createdAt} body={data.body} />
              {data.reviews
                .filter((review) => review.body.trim() || review.state !== 'COMMENTED')
                .map((review) => (
                  <div key={review.id} className="grid gap-1">
                    <span className="flex items-center gap-2 text-xs text-muted-foreground">
                      <UserChip user={review.author} />
                      <Badge variant="outline">
                        {review.state.toLowerCase().replace('_', ' ')}
                      </Badge>
                      {review.submittedAt ? relativeTime(review.submittedAt) : null}
                    </span>
                    {review.body.trim() ? (
                      <CommentCard
                        author={review.author}
                        createdAt={review.submittedAt ?? data.createdAt}
                        body={review.body}
                      />
                    ) : null}
                  </div>
                ))}
              {data.comments.map((item) => (
                <div key={item.id} className="grid gap-1">
                  <CommentMinimize subjectId={item.nodeId} state={item}>
                    <div className="grid gap-1">
                      <CommentCard
                        author={item.author}
                        createdAt={item.createdAt}
                        body={item.body}
                      />
                      <CommentTools
                        owner={owner}
                        repo={repo}
                        number={number}
                        commentId={item.id}
                        body={item.body}
                        authorLogin={item.author?.login ?? null}
                      />
                    </div>
                  </CommentMinimize>
                </div>
              ))}
              <ReviewPanel
                owner={owner}
                repo={repo}
                number={number}
                queued={queued}
                onQueuedChange={setQueued}
                pendingReviewId={pendingReviewId}
                onPendingReviewChange={setPendingReviewId}
              />
              <CommentComposer
                pending={comment.isPending}
                onSubmit={(body) => comment.mutate({ owner, repo, number, body })}
              />
            </>
          ) : section === 'files' ? (
            <>
              {queued.length ? (
                <p className="rounded-md border border-border bg-muted/40 px-3 py-2 text-sm text-muted-foreground">
                  {t('repository.thread.queuedNotice', {
                    count: queued.length,
                    comments: t(
                      queued.length === 1
                        ? 'repository.thread.commentOne'
                        : 'repository.thread.commentMany',
                    ),
                  })}
                </p>
              ) : null}
              <PrFiles
                owner={owner}
                repo={repo}
                number={number}
                files={data.files}
                renderFileFooter={(file) => (
                  <InlineCommentForm
                    path={file.filename}
                    onQueue={(comment) => setQueued((current) => [...current, comment])}
                  />
                )}
              />
            </>
          ) : data.checks.length === 0 ? (
            <p className="text-sm text-muted-foreground">{t('repository.thread.noChecks')}</p>
          ) : (
            data.checks.map((check) => (
              <CheckRow key={check.id} owner={owner} repo={repo} check={check} />
            ))
          )}
        </div>
      </ScrollArea>
    </div>
  );
}
>>>>>>>> origin/agent/strangler-database:plugins/forge/components/github/thread-detail/part-02.tsx
