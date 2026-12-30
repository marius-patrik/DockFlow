/** Part 2 of 2 — split from ../discussions.tsx; entry re-exports all parts. */

import {
  FormErrorSummary,
  focusFormField,
  RequiredMark,
} from '@dockflow/lib/components/FormErrorSummary';
import { PanelError } from '@dockflow/lib/components/PanelStates';
import { Badge } from '@dockflow/lib/components/ui/badge';
import { Button } from '@dockflow/lib/components/ui/button';
import { Input } from '@dockflow/lib/components/ui/input';
import { ScrollArea } from '@dockflow/lib/components/ui/scroll-area';
import { Skeleton } from '@dockflow/lib/components/ui/skeleton';
import { Textarea } from '@dockflow/lib/components/ui/textarea';
import { toast } from '@dockflow/lib/components/ui/toast';
import { requestConfirm } from '@dockflow/lib/confirm/request-confirm';
import { validateRequiredText } from '@dockflow/lib/form-errors/validate-required-text';
import { useMutation, useQuery } from '@tanstack/react-query';
import { cn } from 'cn';
import { ArrowLeft, ArrowUp, CheckCircle2 } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
<<<<<<<< HEAD:plugins/forge/components/github/discussions/discussion-detail.tsx
import { focusFormField } from '@/components/focus-form-field';
import { FormErrorSummary } from '@/components/form-error-summary';
import { PanelError } from '@/components/panel-error';
import { RequiredMark } from '@/components/required-mark';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Skeleton } from '@/components/ui/skeleton';
import { Textarea } from '@/components/ui/textarea';
import { toast } from '@/components/ui/toast';
import { requestConfirm } from '@/lib/confirm/request-confirm';
import { validateRequiredText } from '@/lib/form-errors/validate-required-text';
import type { GitHubRoute } from '@/lib/github-route';
import { normalizeReactionGroups } from '@/lib/normalize-reaction-groups';
import { pollPercent } from '@/lib/poll-percent';
import { useTRPC } from '@/lib/trpc';
import { CommentCard } from '../comment-card';
import { CommentComposer } from '../comment-composer';
========
import { normalizeReactionGroups, pollPercent } from '../../../functions/github-discussion';
import type { GitHubRoute } from '../../../functions/github-route';
import { getForgeHost } from '../../forge-host/get-forge-host';
>>>>>>>> origin/agent/strangler-database:plugins/forge/components/github/discussions/part-02.tsx
import { CommentMinimize } from '../comment-minimize';
import { githubErrorToast } from '../github-error-toast';
import { relativeTime } from '../relative-time';
import { splitRepo } from '../split-repo';
import { useInvalidateGitHub } from '../use-invalidate-git-hub';
import { UserChip } from '../user-chip';
import { categoryLabel } from './category-label';

export function DiscussionDetail({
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
  const invalidate = useInvalidateGitHub();
  const { owner, repo } = splitRepo(fullName);
  const [editing, setEditing] = useState(false);
  const [draftTitle, setDraftTitle] = useState('');
  const [draftBody, setDraftBody] = useState('');
  const [replyTo, setReplyTo] = useState<string | null>(null);
  const [labelsOpen, setLabelsOpen] = useState(false);
  const [editingCommentId, setEditingCommentId] = useState<string | null>(null);
  const [commentDraft, setCommentDraft] = useState('');
  const [labelDraft, setLabelDraft] = useState<string[] | null>(null);
  const [commentSubmitted, setCommentSubmitted] = useState(false);
  const [editSubmitted, setEditSubmitted] = useState(false);
  const discussion = useQuery(
    trpc.integrations.githubDiscussion.queryOptions({ owner, repo, number }),
  );
  const comment = useMutation(
    trpc.integrations.githubCommentDiscussion.mutationOptions({
      onSuccess: () => {
        setReplyTo(null);
        invalidate();
      },
      onError: githubErrorToast(t('repository.couldNotPostComment')),
    }),
  );
  const markAnswer = useMutation(
    trpc.integrations.githubMarkDiscussionAnswer.mutationOptions({
      onSuccess: (_data, variables) => {
        toast.add({
          title: variables.unmark
            ? t('repository.discussion.answerUnmarked')
            : t('repository.discussion.markedAsAnswer'),
        });
        invalidate();
      },
      onError: githubErrorToast(t('repository.discussion.couldNotUpdateAnswer')),
    }),
  );
  const update = useMutation(
    trpc.integrations.githubUpdateDiscussion.mutationOptions({
      onSuccess: () => {
        toast.add({ title: t('repository.discussion.updated') });
        setEditing(false);
        invalidate();
      },
      onError: githubErrorToast(t('repository.discussion.couldNotUpdate')),
    }),
  );

  const labelOptions = useQuery(
    trpc.integrations.githubDiscussionLabelOptions.queryOptions(
      { owner, repo },
      { enabled: labelsOpen },
    ),
  );
  const setLabels = useMutation(
    trpc.integrations.githubSetDiscussionLabels.mutationOptions({
      onSuccess: () => {
        toast.add({ title: t('repository.discussion.labelsUpdated') });
        setLabelsOpen(false);
        setLabelDraft(null);
        invalidate();
      },
      onError: githubErrorToast(t('repository.discussion.couldNotUpdateLabels')),
    }),
  );
  const react = useMutation(
    trpc.integrations.githubDiscussionReaction.mutationOptions({
      onSuccess: () => invalidate(),
      onError: githubErrorToast(t('repository.discussion.couldNotReact')),
    }),
  );
  const upvote = useMutation(
    trpc.integrations.githubDiscussionUpvote.mutationOptions({
      onSuccess: () => invalidate(),
      onError: githubErrorToast(t('repository.discussion.couldNotUpvote')),
    }),
  );
  const updateComment = useMutation(
    trpc.integrations.githubUpdateDiscussionComment.mutationOptions({
      onSuccess: () => {
        setEditingCommentId(null);
        invalidate();
      },
      onError: githubErrorToast(t('repository.discussion.couldNotEditComment')),
    }),
  );
  const deleteComment = useMutation(
    trpc.integrations.githubDeleteDiscussionComment.mutationOptions({
      onSuccess: () => invalidate(),
      onError: githubErrorToast(t('repository.discussion.couldNotDeleteComment')),
    }),
  );
  const pollVote = useMutation(
    trpc.integrations.githubDiscussionPollVote.mutationOptions({
      onSuccess: () => invalidate(),
      onError: githubErrorToast(t('repository.discussion.couldNotVote')),
    }),
  );
  const setState = useMutation(
    trpc.integrations.githubDiscussionState.mutationOptions({
      onSuccess: (_data, variables) => {
        invalidate();
        if (variables.action === 'delete')
          navigate({ kind: 'repo', repo: fullName, tab: 'discussions' });
      },
      onError: githubErrorToast(t('repository.discussion.couldNotUpdateState')),
    }),
  );

  if (discussion.isPending) return <Skeleton className="m-3 h-32 w-auto" />;
  if (discussion.isError)
    return (
      <PanelError
        title={t('repository.discussion.couldNotLoadDiscussion')}
        error={discussion.error}
        onRetry={() => void discussion.refetch()}
      />
    );
  const data = discussion.data;
  const commentFieldId = `github-discussion-comment-${editingCommentId ?? 'edit'}`;
  const commentErrors = commentSubmitted
    ? validateRequiredText(
        [
          {
            fieldId: commentFieldId,
            label: t('repository.discussion.body'),
            value: commentDraft,
          },
        ],
        t('formFieldRequired'),
      )
    : [];
  const commentError = commentErrors[0];
  const submitCommentEdit = (commentId: string) => {
    setCommentSubmitted(true);
    const errors = validateRequiredText(
      [{ fieldId: commentFieldId, label: t('repository.discussion.body'), value: commentDraft }],
      t('formFieldRequired'),
    );
    const first = errors[0];
    if (first) {
      focusFormField(first.fieldId);
      return;
    }
    updateComment.mutate({ commentId, body: commentDraft.trim() });
  };
  const editErrors = editSubmitted
    ? validateRequiredText(
        [
          {
            fieldId: 'github-discussion-edit-title',
            label: t('repository.discussion.discussionTitle'),
            value: draftTitle,
          },
        ],
        t('formFieldRequired'),
      )
    : [];
  const editTitleError = editErrors[0];
  const submitEdit = () => {
    setEditSubmitted(true);
    const errors = validateRequiredText(
      [
        {
          fieldId: 'github-discussion-edit-title',
          label: t('repository.discussion.discussionTitle'),
          value: draftTitle,
        },
      ],
      t('formFieldRequired'),
    );
    const first = errors[0];
    if (first) {
      focusFormField(first.fieldId);
      return;
    }
    update.mutate({ discussionId: data.id, title: draftTitle.trim(), body: draftBody });
  };

  const answerButton = (commentId: string, isAnswer: boolean) => (
    <Button
      size="sm"
      variant="ghost"
      className={cn('h-7 px-1.5', isAnswer && 'text-success')}
      disabled={markAnswer.isPending}
      onClick={() => markAnswer.mutate({ commentId, unmark: isAnswer || undefined })}
    >
      <CheckCircle2 className="size-3.5" />{' '}
      {isAnswer ? t('repository.discussion.answerUnmark') : t('repository.discussion.markAsAnswer')}
    </Button>
  );

  const reactionBar = (
    subjectId: string,
    reactions: Array<{ content: string; count: number; viewerHasReacted: boolean }>,
  ) => (
    <span className="flex flex-wrap items-center gap-1">
      {normalizeReactionGroups(reactions)
        .filter((group) => group.count > 0 || group.viewerHasReacted)
        .map((group) => (
          <Button
            variant="secondary"
            size="sm"
            key={group.content}
            type="button"
            aria-pressed={group.viewerHasReacted}
            data-highlight-active={group.viewerHasReacted || undefined}
            disabled={react.isPending}
            onClick={() =>
              react.mutate({ subjectId, content: group.content, add: !group.viewerHasReacted })
            }
            className={cn(
              'rounded-full border border-border px-2 py-0.5 text-xs hover:bg-accent',
              group.viewerHasReacted && 'font-medium',
            )}
          >
            {group.emoji} {group.count}
          </Button>
        ))}
      {normalizeReactionGroups(reactions)
        .filter((group) => group.count === 0 && !group.viewerHasReacted)
        .map((group) => (
          <Button
            variant="ghost"
            size="sm"
            key={group.content}
            type="button"
            aria-label={group.content}
            disabled={react.isPending}
            onClick={() => react.mutate({ subjectId, content: group.content, add: true })}
            className="rounded-full px-1.5 py-0.5 text-xs opacity-60 hover:bg-accent hover:opacity-100"
          >
            {group.emoji}
          </Button>
        ))}
    </span>
  );

  const commentActions = (item: {
    id: string;
    body: string;
    upvotes: number;
    viewerHasUpvoted: boolean;
    viewerCanUpdate: boolean;
    viewerCanDelete: boolean;
    reactions: Array<{ content: string; count: number; viewerHasReacted: boolean }>;
  }) => (
    <span className="grid gap-1">
      <span className="flex flex-wrap items-center gap-1 text-xs text-muted-foreground">
        <Button
          variant="secondary"
          size="default"
          type="button"
          aria-pressed={item.viewerHasUpvoted}
          data-highlight-active={item.viewerHasUpvoted || undefined}
          aria-label={t(
            item.viewerHasUpvoted
              ? 'repository.discussion.removeUpvote'
              : 'repository.discussion.upvote',
          )}
          disabled={upvote.isPending}
          onClick={() => upvote.mutate({ subjectId: item.id, add: !item.viewerHasUpvoted })}
          className={cn(
            'inline-flex items-center gap-0.5 rounded-full border border-border px-2 py-0.5 hover:bg-accent',
            item.viewerHasUpvoted && 'font-medium',
          )}
        >
          <ArrowUp className="size-3" /> {item.upvotes}
        </Button>
        {item.viewerCanUpdate ? (
          <Button
            size="sm"
            variant="ghost"
            className="h-7 px-1.5"
            onClick={() => {
              setCommentSubmitted(false);
              setEditingCommentId(editingCommentId === item.id ? null : item.id);
              setCommentDraft(item.body);
            }}
          >
            {t('repository.discussion.editComment')}
          </Button>
        ) : null}
        {item.viewerCanDelete ? (
          <Button
            size="sm"
            variant="ghost"
            className="h-7 px-1.5"
            disabled={deleteComment.isPending}
            onClick={async () => {
              if (
                await requestConfirm({
                  title: t('repository.discussion.deleteCommentQuestion'),
                  actionLabel: t('repository.discussion.deleteComment'),
                  destructive: true,
                })
              )
                deleteComment.mutate({ commentId: item.id });
            }}
          >
            {t('repository.discussion.deleteComment')}
          </Button>
        ) : null}
      </span>
      {reactionBar(item.id, item.reactions)}
      {editingCommentId === item.id ? (
        <span className="grid gap-1.5">
          <FormErrorSummary errors={commentErrors} />
          <span className="grid gap-1">
            <label htmlFor={commentFieldId} className="text-xs text-muted-foreground">
              {t('repository.discussion.body')}
              <RequiredMark />
            </label>
            <Textarea
              id={commentFieldId}
              value={commentDraft}
              onChange={(event) => setCommentDraft(event.target.value)}
              onKeyDown={(event) => {
                if ((event.metaKey || event.ctrlKey) && event.key === 'Enter') {
                  event.preventDefault();
                  submitCommentEdit(item.id);
                }
              }}
              rows={4}
              className="min-w-0"
              aria-required="true"
              aria-invalid={!!commentError}
              aria-describedby={commentError ? `${commentFieldId}-error` : undefined}
            />
            {commentError ? (
              <span id={`${commentFieldId}-error`} className="text-xs text-destructive">
                {commentError.message}
              </span>
            ) : null}
          </span>
          <span className="flex gap-1.5">
            <Button
              size="sm"
              disabled={updateComment.isPending}
              onClick={() => submitCommentEdit(item.id)}
            >
              {t('repository.discussion.saveComment')}
            </Button>
            <Button size="sm" variant="outline" onClick={() => setEditingCommentId(null)}>
              {t('repository.cancel')}
            </Button>
          </span>
        </span>
      ) : null}
    </span>
  );
  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col">
      <div className="flex min-w-0 items-center gap-2 px-3 pt-3 text-xs">
        <Button
          size="sm"
          variant="ghost"
          className="h-7 px-1.5"
          onClick={() => navigate({ kind: 'repo', repo: fullName, tab: 'discussions' })}
        >
          <ArrowLeft className="size-3.5" /> {fullName}
        </Button>
        {data.closed ? <Badge variant="secondary">{t('repository.stateClosed')}</Badge> : null}
        {data.locked ? (
          <Badge variant="secondary">{t('repository.discussion.locked')}</Badge>
        ) : null}
        {data.viewerCanClose ? (
          <Button
            size="sm"
            variant="ghost"
            className="h-7 px-1.5"
            disabled={setState.isPending}
            onClick={() =>
              setState.mutate({
                discussionId: data.id,
                action: data.closed ? 'reopen' : 'close',
              })
            }
          >
            {data.closed
              ? t('repository.discussion.reopenDiscussion')
              : t('repository.discussion.closeDiscussion')}
          </Button>
        ) : null}
        {data.viewerCanDelete ? (
          <Button
            size="sm"
            variant="ghost"
            className="h-7 px-1.5 text-destructive"
            disabled={setState.isPending}
            onClick={async () => {
              if (
                await requestConfirm({
                  title: t('repository.discussion.deleteDiscussionQuestion'),
                  actionLabel: t('repository.discussion.deleteDiscussion'),
                  destructive: true,
                })
              )
                setState.mutate({ discussionId: data.id, action: 'delete' });
            }}
          >
            {t('repository.discussion.deleteDiscussion')}
          </Button>
        ) : null}
        {!editing ? (
          <Button
            size="sm"
            variant="outline"
            className="ms-auto h-7"
            onClick={() => {
              setEditSubmitted(false);
              setDraftTitle(data.title);
              setDraftBody(data.body);
              setEditing(true);
            }}
          >
            {t('repository.edit')}
          </Button>
        ) : null}
      </div>
      <ScrollArea className="min-h-0 min-w-0 flex-1">
        <div className="grid gap-3 px-3 py-3">
          {editing ? (
            <div className="grid gap-2 rounded-md border border-border p-3">
              <FormErrorSummary errors={editErrors} />
              <span className="grid gap-1">
                <label
                  htmlFor="github-discussion-edit-title"
                  className="text-xs text-muted-foreground"
                >
                  {t('repository.discussion.discussionTitle')}
                  <RequiredMark />
                </label>
                <Input
                  id="github-discussion-edit-title"
                  value={draftTitle}
                  onChange={(event) => setDraftTitle(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter') {
                      event.preventDefault();
                      submitEdit();
                    }
                  }}
                  aria-required="true"
                  aria-invalid={!!editTitleError}
                  aria-describedby={
                    editTitleError ? 'github-discussion-edit-title-error' : undefined
                  }
                />
                {editTitleError ? (
                  <span
                    id="github-discussion-edit-title-error"
                    className="text-xs text-destructive"
                  >
                    {editTitleError.message}
                  </span>
                ) : null}
              </span>
              <Textarea
                value={draftBody}
                onChange={(event) => setDraftBody(event.target.value)}
                aria-label={t('repository.discussion.body')}
                rows={6}
              />
              <span className="flex justify-end gap-1.5">
                <Button size="sm" variant="outline" onClick={() => setEditing(false)}>
                  {t('repository.cancel')}
                </Button>
                <Button size="sm" disabled={update.isPending} onClick={submitEdit}>
                  {update.isPending ? t('repository.saving') : t('repository.saveChanges')}
                </Button>
              </span>
            </div>
          ) : (
            <div className="grid gap-1">
              <h2 className="text-base font-semibold break-words">
                {data.title}{' '}
                <span className="font-normal text-muted-foreground">#{data.number}</span>
              </h2>
              <span className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                <UserChip user={data.author} />{' '}
                {t('repository.discussion.started', { time: relativeTime(data.createdAt) })}
                {categoryLabel(data.category) ? (
                  <Badge variant="outline">{categoryLabel(data.category)}</Badge>
                ) : null}
                <Button
                  variant="secondary"
                  size="default"
                  type="button"
                  aria-pressed={data.viewerHasUpvoted}
                  data-highlight-active={data.viewerHasUpvoted || undefined}
                  aria-label={
                    data.viewerHasUpvoted
                      ? t('repository.discussion.removeUpvote')
                      : t('repository.discussion.upvote')
                  }
                  disabled={upvote.isPending}
                  onClick={() => upvote.mutate({ subjectId: data.id, add: !data.viewerHasUpvoted })}
                  className={cn(
                    'inline-flex items-center gap-0.5 rounded-md px-1.5 py-0.5 hover:bg-accent',
                    data.viewerHasUpvoted && 'font-medium',
                  )}
                >
                  <ArrowUp className="size-3" /> {data.upvotes}
                </Button>
              </span>
            </div>
          )}
          {!editing ? (
            <CommentCard author={data.author} createdAt={data.createdAt} body={data.body} />
          ) : null}

          <div className="grid gap-2 rounded-md border border-border p-3">
            <span className="flex flex-wrap items-center gap-1.5">
              <span className="text-xs font-medium">{t('repository.discussion.labels')}</span>
              {data.labels.length === 0 ? (
                <span className="text-xs text-muted-foreground">
                  {t('repository.discussion.noLabels')}
                </span>
              ) : (
                data.labels.map((label) => (
                  <Badge
                    key={label.id}
                    variant="outline"
                    style={{ borderColor: `#${label.color}` }}
                  >
                    {label.name}
                  </Badge>
                ))
              )}
              {data.viewerCanLabel ? (
                <Button
                  size="sm"
                  variant="ghost"
                  className="h-7 px-1.5"
                  onClick={() => {
                    setLabelDraft(data.labels.map((label) => label.id));
                    setLabelsOpen(!labelsOpen);
                  }}
                >
                  {t('repository.discussion.editLabels')}
                </Button>
              ) : null}
            </span>
            {labelsOpen ? (
              <span className="grid gap-1.5">
                <span className="flex flex-wrap gap-1.5">
                  {(labelOptions.data?.items ?? []).map((label) => {
                    const selected = (labelDraft ?? []).includes(label.id);
                    return (
                      <Button
                        variant="secondary"
                        size="sm"
                        key={label.id}
                        type="button"
                        aria-pressed={selected}
                        data-highlight-active={selected || undefined}
                        onClick={() =>
                          setLabelDraft(
                            selected
                              ? (labelDraft ?? []).filter((id) => id !== label.id)
                              : [...(labelDraft ?? []), label.id],
                          )
                        }
                        className={cn(
                          'rounded-full border px-2 py-0.5 text-xs hover:bg-accent',
                          selected && 'font-medium',
                        )}
                        style={{ borderColor: `#${label.color}` }}
                      >
                        {label.name}
                      </Button>
                    );
                  })}
                </span>
                <span className="flex justify-end gap-1.5">
                  <Button size="sm" variant="outline" onClick={() => setLabelsOpen(false)}>
                    {t('repository.cancel')}
                  </Button>
                  <Button
                    size="sm"
                    disabled={setLabels.isPending}
                    onClick={() =>
                      setLabels.mutate({
                        discussionId: data.id,
                        currentLabelIds: data.labels.map((label) => label.id),
                        labelIds: labelDraft ?? [],
                      })
                    }
                  >
                    {t('repository.discussion.saveLabels')}
                  </Button>
                </span>
              </span>
            ) : null}
            {reactionBar(data.id, data.reactions)}
            {data.poll ? (
              <span className="grid gap-1.5">
                <span className="text-sm font-medium">{data.poll.question}</span>
                {data.poll.options.map((option) => (
                  <span key={option.id} className="grid gap-0.5">
                    <span className="flex items-center gap-2 text-xs">
                      <span className="min-w-0 flex-1 truncate">{option.option}</span>
                      <span className="text-muted-foreground">
                        {pollPercent(option.totalVoteCount, data.poll?.totalVoteCount ?? 0)}% ·{' '}
                        {t('repository.discussion.pollVotes', { count: option.totalVoteCount })}
                      </span>
                      {option.viewerHasVoted ? (
                        <Badge variant="outline">{t('repository.discussion.voted')}</Badge>
                      ) : !data.poll?.viewerHasVoted ? (
                        <Button
                          size="sm"
                          variant="outline"
                          className="h-6 px-1.5"
                          disabled={pollVote.isPending}
                          onClick={() => pollVote.mutate({ pollOptionId: option.id })}
                        >
                          {t('repository.discussion.vote')}
                        </Button>
                      ) : null}
                    </span>
                    <span className="h-1.5 overflow-hidden rounded-full bg-muted">
                      <span
                        className="block h-full bg-primary"
                        style={{
                          width: `${pollPercent(option.totalVoteCount, data.poll?.totalVoteCount ?? 0)}%`,
                        }}
                      />
                    </span>
                  </span>
                ))}
              </span>
            ) : null}
          </div>

          {data.comments.map((item) => (
            <div key={item.id} className="grid gap-2">
              <div
                className={cn(
                  'grid gap-1',
                  item.isAnswer && 'rounded-md border border-success/40 p-1',
                )}
              >
                <CommentMinimize subjectId={item.id} state={item}>
                  <div className="grid gap-1">
                    <CommentCard author={item.author} createdAt={item.createdAt} body={item.body} />
                    {commentActions(item)}
                  </div>
                </CommentMinimize>
                <span className="flex flex-wrap items-center gap-1 text-xs text-muted-foreground">
                  {answerButton(item.id, item.isAnswer)}
                  <Button
                    size="sm"
                    variant="ghost"
                    className="h-7 px-1.5"
                    onClick={() => setReplyTo(replyTo === item.id ? null : item.id)}
                  >
                    {t('repository.reply')}
                  </Button>
                </span>
              </div>
              {item.replies.map((reply) => (
                <div key={reply.id} className="ms-6 grid gap-1 border-s border-border ps-3">
                  <CommentMinimize subjectId={reply.id} state={reply}>
                    <div className="grid gap-1">
                      <CommentCard
                        author={reply.author}
                        createdAt={reply.createdAt}
                        body={reply.body}
                      />
                      {commentActions(reply)}
                    </div>
                  </CommentMinimize>
                  <span>{answerButton(reply.id, reply.isAnswer)}</span>
                </div>
              ))}
              {replyTo === item.id ? (
                <div className="ms-6 border-s border-border ps-3">
                  <CommentComposer
                    pending={comment.isPending}
                    placeholder={t('repository.discussion.replyPlaceholder')}
                    onSubmit={(body) =>
                      comment.mutate({ discussionId: data.id, body, replyToId: item.id })
                    }
                  />
                </div>
              ) : null}
            </div>
          ))}
          {data.comments.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              {t('repository.discussion.noCommentsJoin')}
            </p>
          ) : null}
          <CommentComposer
            pending={comment.isPending}
            placeholder={t('repository.discussion.addPlaceholder')}
            onSubmit={(body) => comment.mutate({ discussionId: data.id, body })}
          />
        </div>
      </ScrollArea>
    </div>
  );
}
