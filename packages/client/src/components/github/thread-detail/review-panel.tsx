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
  const trpc = useTRPC();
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
