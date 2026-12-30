import { useMutation, useQuery } from '@tanstack/react-query';
import { cn } from 'cn';
import { Check, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { focusFormField } from '@/components/focus-form-field';
import { FormErrorSummary } from '@/components/form-error-summary';
import { PanelError } from '@/components/panel-error';
import { RequiredMark } from '@/components/required-mark';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { Textarea } from '@/components/ui/textarea';
import { toast } from '@/components/ui/toast';
import { requestConfirm } from '@/lib/confirm/request-confirm';
import { validateRequiredText } from '@/lib/form-errors/validate-required-text';
import { isOwnReviewComment } from '@/lib/is-own-review-comment';
import { useTRPC } from '@/lib/trpc';
import { CommentCard } from '../comment-card';
import { CommentComposer } from '../comment-composer';
import { CommentMinimize } from '../comment-minimize';
import { githubErrorToast } from '../github-error-toast';
import { relativeTime } from '../relative-time';
import { useInvalidateGitHub } from '../use-invalidate-git-hub';
import { UserChip } from '../user-chip';

export function ReviewComments({
  owner,
  repo,
  number,
}: {
  owner: string;
  repo: string;
  number: number;
}) {
  const { t } = useTranslation();
  const trpc = useTRPC();
  const invalidate = useInvalidateGitHub();
  const [replyTo, setReplyTo] = useState<number | null>(null);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [editBody, setEditBody] = useState('');
  // REST reaction summaries carry no viewer state; track toggles locally.
  const [reacted, setReacted] = useState<ReadonlySet<string>>(new Set());
  const [editSubmitted, setEditSubmitted] = useState(false);
  const comments = useQuery(
    trpc.integrations.githubReviewComments.queryOptions({ owner, repo, number }),
  );
  const resolveThread = useMutation(
    trpc.integrations.githubResolveReviewThread.mutationOptions({
      onSuccess: () => {
        toast.add({ title: t('repository.thread.threadResolvedToast') });
        invalidate();
      },
      onError: githubErrorToast(t('repository.thread.couldNotResolveThread')),
    }),
  );
  const unresolveThread = useMutation(
    trpc.integrations.githubUnresolveReviewThread.mutationOptions({
      onSuccess: () => {
        toast.add({ title: t('repository.thread.threadUnresolvedToast') });
        invalidate();
      },
      onError: githubErrorToast(t('repository.thread.couldNotResolveThread')),
    }),
  );
  const applySuggestion = useMutation(
    trpc.integrations.githubApplySuggestion.mutationOptions({
      onSuccess: () => {
        toast.add({ title: t('repository.thread.suggestionApplied') });
        invalidate();
      },
      onError: githubErrorToast(t('repository.thread.couldNotApplySuggestion')),
    }),
  );
  const updateComment = useMutation(
    trpc.integrations.githubUpdateReviewComment.mutationOptions({
      onSuccess: () => {
        setEditingId(null);
        invalidate();
      },
      onError: githubErrorToast(t('repository.thread.couldNotEditReviewComment')),
    }),
  );
  const deleteComment = useMutation(
    trpc.integrations.githubDeleteReviewComment.mutationOptions({
      onSuccess: () => invalidate(),
      onError: githubErrorToast(t('repository.thread.couldNotDeleteReviewComment')),
    }),
  );
  const react = useMutation(
    trpc.integrations.githubReviewCommentReaction.mutationOptions({
      onSuccess: (_data, variables) => {
        setReacted((current) => {
          const next = new Set(current);
          const key = `${variables.commentId}:${variables.content}`;
          if (variables.add) next.add(key);
          else next.delete(key);
          return next;
        });
        invalidate();
      },
      onError: githubErrorToast(t('repository.thread.couldNotReactReviewComment')),
    }),
  );
  const reply = useMutation(
    trpc.integrations.githubReplyReviewComment.mutationOptions({
      onSuccess: () => {
        setReplyTo(null);
        invalidate();
      },
      onError: githubErrorToast(t('repository.thread.couldNotReplyReview')),
    }),
  );
  if (comments.isPending) return <Skeleton className="h-16 w-full" />;
  if (comments.isError)
    return (
      <PanelError
        title={t('repository.thread.couldNotLoadReviewComments')}
        error={comments.error}
      />
    );
  const items = comments.data.items;
  const editFieldId = `github-review-comment-${editingId ?? 'edit'}`;
  const editErrors = editSubmitted
    ? validateRequiredText(
        [{ fieldId: editFieldId, label: t('repository.thread.editComment'), value: editBody }],
        t('formFieldRequired'),
      )
    : [];
  const editError = editErrors[0];
  const submitEdit = (commentId: number) => {
    setEditSubmitted(true);
    const errors = validateRequiredText(
      [{ fieldId: editFieldId, label: t('repository.thread.editComment'), value: editBody }],
      t('formFieldRequired'),
    );
    const first = errors[0];
    if (first) {
      focusFormField(first.fieldId);
      return;
    }
    updateComment.mutate({ owner, repo, commentId, body: editBody.trim() });
  };
  if (items.length === 0)
    return (
      <p className="text-sm text-muted-foreground">
        {t('repository.thread.noInlineReviewComments')}
      </p>
    );
  const topLevel = items.filter((item) => !item.inReplyToId);
  const repliesOf = (id: number) => items.filter((item) => item.inReplyToId === id);
  const renderComment = (item: (typeof items)[number], isReply: boolean) => (
    <div key={item.id} className={cn('grid gap-1', isReply && 'ms-6 border-s border-border ps-3')}>
      <span className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
        <UserChip user={item.author} />
        <span className="font-mono">
          {item.path}
          {item.line ? `:${item.line}` : ''}
        </span>
        {item.side ? (
          <Badge variant="outline">
            {t(item.side === 'LEFT' ? 'repository.thread.sideLeft' : 'repository.thread.sideRight')}
          </Badge>
        ) : null}
        <span>{relativeTime(item.createdAt)}</span>
        {item.updatedAt !== item.createdAt ? (
          <span>· {t('repository.thread.reviewCommentEdited')}</span>
        ) : null}
        {!isReply && item.isResolved ? (
          <Badge variant="secondary">{t('repository.thread.threadResolved')}</Badge>
        ) : null}
        {!isReply && item.isOutdated ? (
          <Badge variant="outline">{t('repository.thread.threadOutdated')}</Badge>
        ) : null}
      </span>
      {editingId === item.id ? (
        <div className="grid gap-1.5">
          <FormErrorSummary errors={editErrors} />
          <span className="grid gap-1">
            <label htmlFor={editFieldId} className="text-xs text-muted-foreground">
              {t('repository.thread.editComment')}
              <RequiredMark />
            </label>
            <Textarea
              id={editFieldId}
              value={editBody}
              onChange={(event) => setEditBody(event.target.value)}
              onKeyDown={(event) => {
                if ((event.metaKey || event.ctrlKey) && event.key === 'Enter') {
                  event.preventDefault();
                  submitEdit(item.id);
                }
              }}
              rows={4}
              className="min-w-0"
              aria-required="true"
              aria-invalid={!!editError}
              aria-describedby={editError ? `${editFieldId}-error` : undefined}
            />
            {editError ? (
              <span id={`${editFieldId}-error`} className="text-xs text-destructive">
                {editError.message}
              </span>
            ) : null}
          </span>
          <span className="flex flex-wrap gap-1.5">
            <Button
              size="sm"
              className="h-7"
              disabled={updateComment.isPending}
              onClick={() => submitEdit(item.id)}
            >
              {t('repository.save')}
            </Button>
            <Button size="sm" variant="ghost" className="h-7" onClick={() => setEditingId(null)}>
              {t('repository.cancel')}
            </Button>
          </span>
        </div>
      ) : (
        <CommentMinimize subjectId={item.nodeId} state={item}>
          <CommentCard author={item.author} createdAt={item.createdAt} body={item.body} />
        </CommentMinimize>
      )}
      <span className="flex flex-wrap items-center gap-1">
        {item.reactions.map((reaction) => {
          const active = reacted.has(`${item.id}:${reaction.content}`);
          return (
            <Button
              key={reaction.content}
              size="sm"
              variant={active ? 'secondary' : 'ghost'}
              className="h-6 px-1.5 text-xs"
              disabled={react.isPending}
              aria-label={reaction.content}
              onClick={() =>
                react.mutate({
                  owner,
                  repo,
                  commentId: item.id,
                  content: reaction.content,
                  add: !active,
                })
              }
            >
              {reaction.emoji}
              {reaction.count > 0 ? ` ${reaction.count}` : ''}
            </Button>
          );
        })}
        {isOwnReviewComment(item.author?.login, comments.data.viewerLogin) &&
        editingId !== item.id ? (
          <>
            <Button
              size="sm"
              variant="ghost"
              className="h-6 px-1.5 text-xs"
              onClick={() => {
                setEditSubmitted(false);
                setEditingId(item.id);
                setEditBody(item.body);
              }}
            >
              {t('repository.thread.editReviewComment')}
            </Button>
            <Button
              size="sm"
              variant="ghost"
              className="h-6 px-1.5 text-xs"
              disabled={deleteComment.isPending}
              onClick={async () => {
                if (
                  await requestConfirm({
                    title: t('repository.thread.deleteReviewCommentQuestion'),
                    actionLabel: t('repository.thread.deleteReviewComment'),
                    destructive: true,
                  })
                )
                  deleteComment.mutate({ owner, repo, commentId: item.id });
              }}
            >
              <Trash2 className="size-3" /> {t('repository.thread.deleteReviewComment')}
            </Button>
          </>
        ) : null}
      </span>
      {!isReply && item.suggestion !== null ? (
        <div className="grid gap-1.5 rounded-md border border-border p-2">
          <span className="text-xs font-medium text-muted-foreground">
            {t('repository.thread.suggestedChange')}
            {item.startLine && item.line && item.startLine !== item.line
              ? ` · ${item.path}:${item.startLine}-${item.line}`
              : ''}
          </span>
          {item.suggestion === '' ? (
            <p className="text-sm text-muted-foreground">
              {t('repository.thread.suggestionDeletesLines')}
            </p>
          ) : (
            <pre className="min-w-0 overflow-x-auto whitespace-pre-wrap font-mono text-xs">
              {item.suggestion}
            </pre>
          )}
          <span>
            <Button
              size="sm"
              variant="outline"
              className="h-7"
              disabled={applySuggestion.isPending || item.side !== 'RIGHT'}
              onClick={() => applySuggestion.mutate({ owner, repo, number, commentId: item.id })}
            >
              <Check className="size-3.5" />{' '}
              {applySuggestion.isPending
                ? t('repository.thread.applyingSuggestion')
                : t('repository.thread.applySuggestion')}
            </Button>
          </span>
        </div>
      ) : null}
    </div>
  );
  return (
    <div className="grid gap-2">
      {topLevel.map((item) => (
        <div key={item.id} className="grid gap-2">
          {renderComment(item, false)}
          {repliesOf(item.id).map((replyItem) => renderComment(replyItem, true))}
          {replyTo === item.id ? (
            <div className="ms-6 border-s border-border ps-3">
              <CommentComposer
                pending={reply.isPending}
                placeholder={t('repository.thread.replyThreadPlaceholder')}
                onSubmit={(body) => reply.mutate({ owner, repo, number, commentId: item.id, body })}
              />
            </div>
          ) : (
            <span className="ms-6 flex flex-wrap items-center gap-1.5">
              <Button
                size="sm"
                variant="ghost"
                className="h-7 px-1.5"
                onClick={() => setReplyTo(item.id)}
              >
                {t('repository.reply')}
              </Button>
              {item.threadId ? (
                <Button
                  size="sm"
                  variant="ghost"
                  className="h-7 px-1.5"
                  disabled={resolveThread.isPending || unresolveThread.isPending}
                  onClick={() =>
                    item.isResolved
                      ? unresolveThread.mutate({ threadId: item.threadId ?? '' })
                      : resolveThread.mutate({ threadId: item.threadId ?? '' })
                  }
                >
                  <Check className="size-3.5" />{' '}
                  {t(
                    item.isResolved
                      ? 'repository.thread.unresolveThread'
                      : 'repository.thread.resolveThread',
                  )}
                </Button>
              ) : null}
            </span>
          )}
        </div>
      ))}
      {/* Replies whose parent fell outside the fetched page still show. */}
      {items
        .filter(
          (item) => item.inReplyToId && !topLevel.some((parent) => parent.id === item.inReplyToId),
        )
        .map((item) => renderComment(item, true))}
    </div>
  );
}
