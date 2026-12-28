import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { cn } from 'cn';
import {
  ArrowLeft,
  Check,
  GitMerge,
  GitPullRequest,
  Plus,
  Trash2,
  UserPlus,
  X,
} from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { PanelError } from '@/components/PanelStates';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Skeleton } from '@/components/ui/skeleton';
import { Textarea } from '@/components/ui/textarea';
import { toast } from '@/components/ui/toast';
import { isOwnReviewComment, suggestionBlock } from '@/lib/github-review-threads';
import type { GitHubRoute } from '@/lib/github-route';
import { useTRPC } from '@/lib/trpc';
import { CommentMinimize } from './comment-minimize';
import { IssueRelations } from './issue-relations';
import { PrFiles } from './pr-files';
import { CheckRow, MergeReadiness } from './pr-readiness';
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
} from './shared';
import { CommentTools, EditThread, ThreadMeta } from './thread-meta';

function BackBar({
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

function useComment() {
  const { t } = useTranslation();
  const trpc = useTRPC();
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
  const trpc = useTRPC();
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
          className="ml-auto h-7"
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

type ReviewEvent = 'COMMENT' | 'APPROVE' | 'REQUEST_CHANGES';
type DiffSide = 'LEFT' | 'RIGHT';

interface QueuedReviewComment {
  key: string;
  path: string;
  line: number;
  side: DiffSide;
  body: string;
}

let queuedKey = 0;

/** Per-file form in the Files section: queue an inline comment for review. */
function InlineCommentForm({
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
  const lineNumber = Number(line);
  if (!open) {
    return (
      <div className="border-t border-border px-3 py-1.5">
        <Button size="sm" variant="ghost" className="h-7 px-1.5" onClick={() => setOpen(true)}>
          <Plus className="size-3.5" /> {t('repository.thread.addInlineComment')}
        </Button>
      </div>
    );
  }
  return (
    <div className="grid gap-1.5 border-t border-border px-3 py-2">
      <span className="flex flex-wrap items-center gap-1.5 text-xs">
        <span className="flex items-center gap-1 text-muted-foreground">
          {t('repository.thread.line')}
          <Input
            value={line}
            onChange={(event) => setLine(event.target.value)}
            inputMode="numeric"
            placeholder="42"
            aria-label={t('repository.thread.lineNumberIn', { path })}
            className="h-7 w-20 text-xs"
          />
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
      <Textarea
        value={body}
        onChange={(event) => setBody(event.target.value)}
        placeholder={t('repository.thread.inlineCommentPlaceholder')}
        aria-label={t('repository.thread.inlineCommentOn', { path })}
        rows={3}
        className="min-w-0"
      />
      <span className="flex justify-end gap-1.5">
        <Button
          size="sm"
          variant="ghost"
          className="mr-auto h-7 px-1.5"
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
        <Button
          size="sm"
          className="h-7"
          disabled={!Number.isInteger(lineNumber) || lineNumber <= 0 || !body.trim()}
          onClick={() => {
            queuedKey += 1;
            onQueue({
              key: `queued-${queuedKey}`,
              path,
              line: lineNumber,
              side,
              body: body.trim(),
            });
            setBody('');
            setLine('');
            setOpen(false);
            toast.add({ title: t('repository.thread.inlineQueued') });
          }}
        >
          {t('repository.thread.addToPendingReview')}
        </Button>
      </span>
    </div>
  );
}

function ReviewComments({ owner, repo, number }: { owner: string; repo: string; number: number }) {
  const { t } = useTranslation();
  const trpc = useTRPC();
  const invalidate = useInvalidateGitHub();
  const [replyTo, setReplyTo] = useState<number | null>(null);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [editBody, setEditBody] = useState('');
  // REST reaction summaries carry no viewer state; track toggles locally.
  const [reacted, setReacted] = useState<ReadonlySet<string>>(new Set());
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
  if (items.length === 0)
    return (
      <p className="text-sm text-muted-foreground">
        {t('repository.thread.noInlineReviewComments')}
      </p>
    );
  const topLevel = items.filter((item) => !item.inReplyToId);
  const repliesOf = (id: number) => items.filter((item) => item.inReplyToId === id);
  const renderComment = (item: (typeof items)[number], isReply: boolean) => (
    <div key={item.id} className={cn('grid gap-1', isReply && 'ml-6 border-l border-border pl-3')}>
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
          <Textarea
            value={editBody}
            onChange={(event) => setEditBody(event.target.value)}
            rows={4}
            className="min-w-0"
          />
          <span className="flex flex-wrap gap-1.5">
            <Button
              size="sm"
              className="h-7"
              disabled={updateComment.isPending || !editBody.trim()}
              onClick={() =>
                updateComment.mutate({ owner, repo, commentId: item.id, body: editBody.trim() })
              }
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
              onClick={() => {
                if (window.confirm(t('repository.thread.deleteReviewCommentQuestion')))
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
            <div className="ml-6 border-l border-border pl-3">
              <CommentComposer
                pending={reply.isPending}
                placeholder={t('repository.thread.replyThreadPlaceholder')}
                onSubmit={(body) => reply.mutate({ owner, repo, number, commentId: item.id, body })}
              />
            </div>
          ) : (
            <span className="ml-6 flex flex-wrap items-center gap-1.5">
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

function ReviewPanel({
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

  return (
    <section
      aria-label={t('repository.thread.review')}
      className="grid gap-2 rounded-md border border-border p-3"
    >
      <h3 className="text-sm font-medium">{t('repository.thread.review')}</h3>
      <Textarea
        value={body}
        onChange={(event) => setBody(event.target.value)}
        placeholder={t('repository.thread.reviewSummaryPlaceholder')}
        aria-label={t('repository.thread.reviewSummary')}
        rows={3}
        className="min-w-0"
      />
      <span className="flex flex-wrap items-center gap-1.5">
        <Button
          size="sm"
          variant="outline"
          className="h-7"
          disabled={reviewPending || !body.trim()}
          onClick={() => submitReview.mutate({ ...base, event: 'COMMENT', body: body.trim() })}
        >
          {t('repository.comment')}
        </Button>
        <Button
          size="sm"
          className="h-7"
          disabled={reviewPending}
          onClick={() => submitReview.mutate({ ...base, event: 'APPROVE', body: body.trim() })}
        >
          <Check className="size-3.5" /> {t('repository.thread.approve')}
        </Button>
        <Button
          size="sm"
          variant="destructive"
          className="h-7"
          disabled={reviewPending || !body.trim()}
          onClick={() =>
            submitReview.mutate({ ...base, event: 'REQUEST_CHANGES', body: body.trim() })
          }
        >
          <X className="size-3.5" /> {t('repository.thread.requestChanges')}
        </Button>
      </span>

      <span className="flex flex-wrap items-center gap-1.5">
        <Input
          value={reviewers}
          onChange={(event) => setReviewers(event.target.value)}
          placeholder={t('repository.thread.reviewersPlaceholder')}
          aria-label={t('repository.thread.reviewersToRequest')}
          className="h-7 min-w-0 flex-1 text-xs"
        />
        <Button
          size="sm"
          variant="outline"
          className="h-7"
          disabled={parsedReviewers.length === 0 || requestReviewers.isPending}
          onClick={() =>
            requestReviewers.mutate({ ...base, reviewers: userReviewers, teamReviewers })
          }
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
                disabled={submitPending.isPending || (pendingEvent !== 'APPROVE' && !body.trim())}
                onClick={() =>
                  submitPending.mutate({
                    ...base,
                    reviewId: pendingReviewId,
                    event: pendingEvent,
                    body: body.trim(),
                  })
                }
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
  const trpc = useTRPC();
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
        void queryClient.invalidateQueries(trpc.integrations.pathFilter());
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
          <span className="ml-auto flex items-center gap-1.5">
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
          <button
            key={value}
            type="button"
            data-highlight-active={section === value || undefined}
            aria-pressed={section === value}
            onClick={() => setSection(value)}
            className={cn(
              'rounded-md px-2 py-1 text-xs hover:bg-accent',
              section === value
                ? 'bg-accent font-medium text-accent-foreground'
                : 'text-muted-foreground',
            )}
          >
            {label}
          </button>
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
