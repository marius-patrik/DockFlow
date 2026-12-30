<<<<<<<< HEAD:plugins/forge/components/github/thread-detail/review-comments.tsx
import { useMutation, useQuery } from '@tanstack/react-query';
========
/** Part 1 of 2 — split from ../thread-detail.tsx; entry re-exports all parts. */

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
import { collectFormErrors } from '@dockflow/lib/form-errors/collect-form-errors';
import { validateRequiredText } from '@dockflow/lib/form-errors/validate-required-text';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
>>>>>>>> origin/agent/strangler-database:plugins/forge/components/github/thread-detail/part-01.tsx
import { cn } from 'cn';
import { Check, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
<<<<<<<< HEAD:plugins/forge/components/github/thread-detail/review-comments.tsx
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
========
import { isOwnReviewComment, suggestionBlock } from '../../../functions/github-review-threads';
import type { GitHubRoute } from '../../../functions/github-route';
import { getForgeHost } from '../../forge-host/get-forge-host';
import { CommentMinimize } from '../comment-minimize';
import { IssueRelations } from '../issue-relations';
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

export function BackBar({
  fullName,
  tab,
  navigate,
  children,
}: {
  fullName: string;
  tab: 'issues' | 'pulls' | 'files';
  navigate: (route: GitHubRoute) => void;
  children?: React.ReactNode;
}) {
  return (
    <div className="flex min-w-0 items-center gap-2 px-3 pt-3 text-xs">
      <Button
        size="sm"
        variant="ghost"
        className="h-7 px-1.5"
        onClick={() => navigate({ kind: 'repo', repo: fullName, tab })}
      >
        <ArrowLeft className="size-3.5" /> {fullName}
      </Button>
      {children}
    </div>
  );
}

export function useComment() {
  const { t } = useTranslation();
  const trpc = getForgeHost().useForgeApi();
  const queryClient = useQueryClient();
  return useMutation(
    trpc.integrations.githubComment.mutationOptions({
      onSuccess: () => void queryClient.invalidateQueries(trpc.integrations.pathFilter()),
      onError: (error) =>
        toast.add({ title: t('repository.couldNotPostComment'), description: error.message }),
    }),
  );
}

export function IssueDetail({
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
  const issue = useQuery(trpc.integrations.githubIssue.queryOptions({ owner, repo, number }));
  const comment = useComment();
  const update = useMutation(
    trpc.integrations.githubUpdateIssue.mutationOptions({
      onSuccess: () => void queryClient.invalidateQueries(trpc.integrations.pathFilter()),
      onError: (error) =>
        toast.add({
          title: t('repository.thread.couldNotUpdateIssue'),
          description: error.message,
        }),
    }),
  );

  if (issue.isPending) return <Skeleton className="m-3 h-32 w-auto" />;
  if (issue.isError)
    return <PanelError title={t('repository.thread.couldNotLoadIssue')} error={issue.error} />;
  const data = issue.data;

  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col">
      <BackBar fullName={fullName} tab="issues" navigate={navigate}>
        <StateBadge state={data.state} />
        <Button
          size="sm"
          variant="outline"
          className="ms-auto h-7"
          disabled={update.isPending}
          onClick={() =>
            update.mutate({
              owner,
              repo,
              number,
              state: data.state === 'open' ? 'closed' : 'open',
            })
          }
        >
          {data.state === 'open'
            ? t('repository.thread.closeIssue')
            : t('repository.thread.reopenIssue')}
        </Button>
      </BackBar>
      <ScrollArea className="min-h-0 min-w-0 flex-1">
        <div className="grid gap-3 px-3 py-3">
          <div className="grid gap-1">
            <h2 className="text-base font-semibold">
              {data.title} <span className="font-normal text-muted-foreground">#{data.number}</span>
            </h2>
            <span className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
              <UserChip user={data.author} />{' '}
              {t('repository.thread.opened', { time: relativeTime(data.createdAt) })}
              <LabelChips labels={data.labels} />
              {data.milestone ? <Badge variant="outline">{data.milestone}</Badge> : null}
              {data.assignees.length ? (
                <span className="flex items-center gap-1">
                  {t('repository.thread.assigned')}
                  {data.assignees.map((assignee) =>
                    assignee ? <UserChip key={assignee.login} user={assignee} /> : null,
                  )}
                </span>
              ) : null}
            </span>
          </div>
          <EditThread
            owner={owner}
            repo={repo}
            number={number}
            kind="issue"
            title={data.title}
            body={data.body}
            state={data.state}
          />
          <ThreadMeta
            owner={owner}
            repo={repo}
            number={number}
            kind="issue"
            labels={data.labels}
            assignees={data.assignees}
            milestoneTitle={data.milestone}
            locked={data.locked}
          />
          <IssueRelations
            owner={owner}
            repo={repo}
            number={number}
            title={data.title}
            navigate={navigate}
          />
          <CommentCard author={data.author} createdAt={data.createdAt} body={data.body} />
          {data.comments.map((item) => (
            <div key={item.id} className="grid gap-1">
              <CommentMinimize subjectId={item.nodeId} state={item}>
                <div className="grid gap-1">
                  <CommentCard author={item.author} createdAt={item.createdAt} body={item.body} />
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
          {data.locked ? (
            <p className="text-sm text-muted-foreground">
              {t('repository.thread.lockedConversation')}
            </p>
          ) : (
            <CommentComposer
              pending={comment.isPending}
              onSubmit={(body) => comment.mutate({ owner, repo, number, body })}
            />
          )}
        </div>
      </ScrollArea>
    </div>
  );
}

export type ReviewEvent = 'COMMENT' | 'APPROVE' | 'REQUEST_CHANGES';
export type DiffSide = 'LEFT' | 'RIGHT';

export interface QueuedReviewComment {
  key: string;
  path: string;
  line: number;
  side: DiffSide;
  body: string;
}

export let queuedKey = 0;

/** Per-file form in the Files section: queue an inline comment for review. */
export function InlineCommentForm({
  path,
  onQueue,
}: {
  path: string;
  onQueue: (comment: QueuedReviewComment) => void;
}) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const [line, setLine] = useState('');
  const [side, setSide] = useState<DiffSide>('RIGHT');
  const [body, setBody] = useState('');
  const [submitted, setSubmitted] = useState(false);
  const lineNumber = Number(line);
  const lineFieldId = `github-inline-line-${path}`;
  const bodyFieldId = `github-inline-body-${path}`;
  const validate = () =>
    collectFormErrors([
      {
        fieldId: lineFieldId,
        label: t('repository.thread.lineNumberIn', { path }),
        message:
          Number.isInteger(lineNumber) && lineNumber > 0
            ? null
            : line.trim()
              ? t('repository.thread.lineNumberPositive')
              : t('formFieldRequired'),
      },
      {
        fieldId: bodyFieldId,
        label: t('repository.thread.inlineCommentOn', { path }),
        message: body.trim() ? null : t('formFieldRequired'),
      },
    ]);
  const formErrors = submitted ? validate() : [];
  const lineError = formErrors.find((e) => e.fieldId === lineFieldId);
  const bodyError = formErrors.find((e) => e.fieldId === bodyFieldId);
  const submitQueue = () => {
    setSubmitted(true);
    const first = validate()[0];
    if (first) {
      focusFormField(first.fieldId);
      return;
    }
    queuedKey += 1;
    onQueue({ key: `queued-${queuedKey}`, path, line: lineNumber, side, body: body.trim() });
    setBody('');
    setLine('');
    setSubmitted(false);
    setOpen(false);
    toast.add({ title: t('repository.thread.inlineQueued') });
  };
  if (!open) {
    return (
      <div className="border-t border-border px-3 py-1.5">
        <Button
          size="sm"
          variant="ghost"
          className="h-7 px-1.5"
          onClick={() => {
            setSubmitted(false);
            setOpen(true);
          }}
        >
          <Plus className="size-3.5" /> {t('repository.thread.addInlineComment')}
        </Button>
      </div>
    );
  }
  return (
    <div className="grid gap-1.5 border-t border-border px-3 py-2">
      <FormErrorSummary errors={formErrors} />
      <span className="flex flex-wrap items-end gap-1.5 text-xs">
        <span className="grid gap-1 text-muted-foreground">
          <label htmlFor={lineFieldId}>
            {t('repository.thread.line')}
            <RequiredMark />
          </label>
          <Input
            id={lineFieldId}
            value={line}
            onChange={(event) => setLine(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter') {
                event.preventDefault();
                submitQueue();
              }
            }}
            inputMode="numeric"
            placeholder="42"
            className="h-7 w-20 text-xs"
            aria-required="true"
            aria-invalid={!!lineError}
            aria-describedby={lineError ? `${lineFieldId}-error` : undefined}
          />
          {lineError ? (
            <span id={`${lineFieldId}-error`} className="text-destructive">
              {lineError.message}
            </span>
          ) : null}
        </span>
        <select
          aria-label={t('repository.thread.diffSide')}
          className={selectClassName}
          value={side}
          onChange={(event) => setSide(event.target.value as DiffSide)}
        >
          <option value="RIGHT">{t('repository.thread.newRight')}</option>
          <option value="LEFT">{t('repository.thread.oldLeft')}</option>
        </select>
        <span className="text-muted-foreground">{t('repository.thread.queuedTogether')}</span>
      </span>
      <span className="grid gap-1">
        <label htmlFor={bodyFieldId} className="text-xs text-muted-foreground">
          {t('repository.thread.inlineCommentOn', { path })}
          <RequiredMark />
        </label>
        <Textarea
          id={bodyFieldId}
          value={body}
          onChange={(event) => setBody(event.target.value)}
          onKeyDown={(event) => {
            if ((event.metaKey || event.ctrlKey) && event.key === 'Enter') {
              event.preventDefault();
              submitQueue();
            }
          }}
          placeholder={t('repository.thread.inlineCommentPlaceholder')}
          rows={3}
          className="min-w-0"
          aria-required="true"
          aria-invalid={!!bodyError}
          aria-describedby={bodyError ? `${bodyFieldId}-error` : undefined}
        />
        {bodyError ? (
          <span id={`${bodyFieldId}-error`} className="text-xs text-destructive">
            {bodyError.message}
          </span>
        ) : null}
      </span>
      <span className="flex justify-end gap-1.5">
        <Button
          size="sm"
          variant="ghost"
          className="me-auto h-7 px-1.5"
          onClick={() =>
            setBody((current) =>
              current.includes('```suggestion')
                ? current
                : `${current}${current && !current.endsWith('\n') ? '\n' : ''}${suggestionBlock()}`,
            )
          }
        >
          <Plus className="size-3.5" /> {t('repository.thread.insertSuggestion')}
        </Button>
        <Button size="sm" variant="outline" className="h-7" onClick={() => setOpen(false)}>
          {t('repository.cancel')}
        </Button>
        <Button size="sm" className="h-7" onClick={submitQueue}>
          {t('repository.thread.addToPendingReview')}
        </Button>
      </span>
    </div>
  );
}
>>>>>>>> origin/agent/strangler-database:plugins/forge/components/github/thread-detail/part-01.tsx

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
  const trpc = getForgeHost().useForgeApi();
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
