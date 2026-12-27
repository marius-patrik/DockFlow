import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { cn } from 'cn';
import {
  ArrowLeft,
  Check,
  CheckCircle2,
  CircleDot,
  FileDiff,
  GitMerge,
  GitPullRequest,
  LoaderCircle,
  Plus,
  Trash2,
  UserPlus,
  X,
  XCircle,
} from 'lucide-react';
import { useState } from 'react';
import { PanelError } from '@/components/PanelStates';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Skeleton } from '@/components/ui/skeleton';
import { Textarea } from '@/components/ui/textarea';
import { toast } from '@/components/ui/toast';
import type { GitHubRoute } from '@/lib/github-route';
import { useTRPC } from '@/lib/trpc';
import {
  CommentCard,
  CommentComposer,
  githubErrorToast,
  LabelChips,
  MarkdownBody,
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
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  return useMutation(
    trpc.integrations.githubComment.mutationOptions({
      onSuccess: () => void queryClient.invalidateQueries(trpc.integrations.pathFilter()),
      onError: (error) =>
        toast.add({ title: 'Could not post comment', description: error.message }),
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
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const { owner, repo } = splitRepo(fullName);
  const issue = useQuery(trpc.integrations.githubIssue.queryOptions({ owner, repo, number }));
  const comment = useComment();
  const update = useMutation(
    trpc.integrations.githubUpdateIssue.mutationOptions({
      onSuccess: () => void queryClient.invalidateQueries(trpc.integrations.pathFilter()),
      onError: (error) =>
        toast.add({ title: 'Could not update issue', description: error.message }),
    }),
  );

  if (issue.isPending) return <Skeleton className="m-3 h-32 w-auto" />;
  if (issue.isError) return <PanelError title="Could not load issue" error={issue.error} />;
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
          {data.state === 'open' ? 'Close issue' : 'Reopen issue'}
        </Button>
      </BackBar>
      <ScrollArea className="min-h-0 min-w-0 flex-1">
        <div className="grid gap-3 px-3 py-3">
          <div className="grid gap-1">
            <h2 className="text-base font-semibold">
              {data.title} <span className="font-normal text-muted-foreground">#{data.number}</span>
            </h2>
            <span className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
              <UserChip user={data.author} /> opened {relativeTime(data.createdAt)}
              <LabelChips labels={data.labels} />
              {data.milestone ? <Badge variant="outline">{data.milestone}</Badge> : null}
              {data.assignees.length ? (
                <span className="flex items-center gap-1">
                  assigned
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
          <CommentCard author={data.author} createdAt={data.createdAt} body={data.body} />
          {data.comments.map((item) => (
            <div key={item.id} className="grid gap-1">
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
          ))}
          {data.locked ? (
            <p className="text-sm text-muted-foreground">This conversation is locked.</p>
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
  const [open, setOpen] = useState(false);
  const [line, setLine] = useState('');
  const [side, setSide] = useState<DiffSide>('RIGHT');
  const [body, setBody] = useState('');
  const lineNumber = Number(line);
  if (!open) {
    return (
      <div className="border-t border-border px-3 py-1.5">
        <Button size="sm" variant="ghost" className="h-7 px-1.5" onClick={() => setOpen(true)}>
          <Plus className="size-3.5" /> Add inline comment to review
        </Button>
      </div>
    );
  }
  return (
    <div className="grid gap-1.5 border-t border-border px-3 py-2">
      <span className="flex flex-wrap items-center gap-1.5 text-xs">
        <span className="flex items-center gap-1 text-muted-foreground">
          Line
          <Input
            value={line}
            onChange={(event) => setLine(event.target.value)}
            inputMode="numeric"
            placeholder="42"
            aria-label={`Line number in ${path}`}
            className="h-7 w-20 text-xs"
          />
        </span>
        <select
          aria-label="Diff side"
          className={selectClassName}
          value={side}
          onChange={(event) => setSide(event.target.value as DiffSide)}
        >
          <option value="RIGHT">New (right)</option>
          <option value="LEFT">Old (left)</option>
        </select>
        <span className="text-muted-foreground">
          Queued comments are submitted together as one pending review.
        </span>
      </span>
      <Textarea
        value={body}
        onChange={(event) => setBody(event.target.value)}
        placeholder="Inline comment… (markdown supported)"
        aria-label={`Inline comment on ${path}`}
        rows={3}
        className="min-w-0"
      />
      <span className="flex justify-end gap-1.5">
        <Button size="sm" variant="outline" className="h-7" onClick={() => setOpen(false)}>
          Cancel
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
            toast.add({ title: 'Inline comment queued for review' });
          }}
        >
          Add to pending review
        </Button>
      </span>
    </div>
  );
}

function ReviewComments({ owner, repo, number }: { owner: string; repo: string; number: number }) {
  const trpc = useTRPC();
  const invalidate = useInvalidateGitHub();
  const [replyTo, setReplyTo] = useState<number | null>(null);
  const comments = useQuery(
    trpc.integrations.githubReviewComments.queryOptions({ owner, repo, number }),
  );
  const reply = useMutation(
    trpc.integrations.githubReplyReviewComment.mutationOptions({
      onSuccess: () => {
        setReplyTo(null);
        invalidate();
      },
      onError: githubErrorToast('Could not reply to review comment'),
    }),
  );
  if (comments.isPending) return <Skeleton className="h-16 w-full" />;
  if (comments.isError)
    return <PanelError title="Could not load review comments" error={comments.error} />;
  const items = comments.data.items;
  if (items.length === 0)
    return <p className="text-sm text-muted-foreground">No inline review comments yet.</p>;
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
        {item.side ? <Badge variant="outline">{item.side.toLowerCase()}</Badge> : null}
        <span>{relativeTime(item.createdAt)}</span>
      </span>
      <CommentCard author={item.author} createdAt={item.createdAt} body={item.body} />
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
                placeholder="Reply to this thread… (markdown supported)"
                onSubmit={(body) => reply.mutate({ owner, repo, number, commentId: item.id, body })}
              />
            </div>
          ) : (
            <span className="ml-6">
              <Button
                size="sm"
                variant="ghost"
                className="h-7 px-1.5"
                onClick={() => setReplyTo(item.id)}
              >
                Reply
              </Button>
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
  const trpc = useTRPC();
  const invalidate = useInvalidateGitHub();
  const [body, setBody] = useState('');
  const [reviewers, setReviewers] = useState('');
  const [pendingEvent, setPendingEvent] = useState<ReviewEvent>('COMMENT');
  const base = { owner, repo, number };

  const submitReview = useMutation(
    trpc.integrations.githubSubmitReview.mutationOptions({
      onSuccess: () => {
        toast.add({ title: 'Review submitted' });
        setBody('');
        invalidate();
      },
      onError: githubErrorToast('Could not submit review'),
    }),
  );
  const requestReviewers = useMutation(
    trpc.integrations.githubRequestReviewers.mutationOptions({
      onSuccess: () => {
        toast.add({ title: 'Review requested' });
        setReviewers('');
        invalidate();
      },
      onError: githubErrorToast('Could not request reviewers'),
    }),
  );
  const createPending = useMutation(
    trpc.integrations.githubCreatePendingReview.mutationOptions({
      onSuccess: (data) => {
        toast.add({ title: 'Pending review started' });
        onPendingReviewChange(data.id);
        onQueuedChange([]);
        invalidate();
      },
      onError: githubErrorToast('Could not start pending review'),
    }),
  );
  const submitPending = useMutation(
    trpc.integrations.githubSubmitPendingReview.mutationOptions({
      onSuccess: () => {
        toast.add({ title: 'Pending review submitted' });
        onPendingReviewChange(null);
        setBody('');
        invalidate();
      },
      onError: githubErrorToast('Could not submit pending review'),
    }),
  );
  const deletePending = useMutation(
    trpc.integrations.githubDeletePendingReview.mutationOptions({
      onSuccess: () => {
        toast.add({ title: 'Pending review discarded' });
        onPendingReviewChange(null);
        invalidate();
      },
      onError: githubErrorToast('Could not discard pending review'),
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
    <section aria-label="Review" className="grid gap-2 rounded-md border border-border p-3">
      <h3 className="text-sm font-medium">Review</h3>
      <Textarea
        value={body}
        onChange={(event) => setBody(event.target.value)}
        placeholder="Review summary… (markdown supported; required to comment or request changes)"
        aria-label="Review summary"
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
          Comment
        </Button>
        <Button
          size="sm"
          className="h-7"
          disabled={reviewPending}
          onClick={() => submitReview.mutate({ ...base, event: 'APPROVE', body: body.trim() })}
        >
          <Check className="size-3.5" /> Approve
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
          <X className="size-3.5" /> Request changes
        </Button>
      </span>

      <span className="flex flex-wrap items-center gap-1.5">
        <Input
          value={reviewers}
          onChange={(event) => setReviewers(event.target.value)}
          placeholder="Reviewers: alice, bob, team:core"
          aria-label="Reviewers to request"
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
          <UserPlus className="size-3.5" /> Request review
        </Button>
      </span>

      <div className="grid gap-1.5 border-t border-border pt-2">
        <h4 className="text-xs font-medium text-muted-foreground">Pending review</h4>
        {pendingReviewId !== null ? (
          <>
            <p className="text-sm text-muted-foreground">
              A pending review is open. Submit it with the summary above, or discard it.
            </p>
            <span className="flex flex-wrap items-center gap-1.5">
              <select
                aria-label="Pending review event"
                className={selectClassName}
                value={pendingEvent}
                onChange={(event) => setPendingEvent(event.target.value as ReviewEvent)}
              >
                <option value="COMMENT">Comment</option>
                <option value="APPROVE">Approve</option>
                <option value="REQUEST_CHANGES">Request changes</option>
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
                Submit pending review
              </Button>
              <Button
                size="sm"
                variant="ghost"
                className="h-7 px-1.5 text-destructive"
                disabled={deletePending.isPending}
                onClick={() => deletePending.mutate({ ...base, reviewId: pendingReviewId })}
              >
                <Trash2 className="size-3.5" /> Discard pending
              </Button>
            </span>
          </>
        ) : queued.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            Queue inline comments from the Files section, then start a pending review to submit them
            together.
          </p>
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
                  aria-label={`Remove queued comment on ${comment.path}:${comment.line}`}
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
                  ? 'Starting…'
                  : `Start pending review (${queued.length} inline ${
                      queued.length === 1 ? 'comment' : 'comments'
                    })`}
              </Button>
            </span>
          </>
        )}
      </div>

      <div className="grid gap-2 border-t border-border pt-2">
        <h4 className="text-xs font-medium text-muted-foreground">Inline review comments</h4>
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
        toast.add({ title: data.merged ? 'Pull request merged' : data.message });
        void queryClient.invalidateQueries(trpc.integrations.pathFilter());
      },
      onError: (error) => toast.add({ title: 'Could not merge', description: error.message }),
    }),
  );
  const update = useMutation(
    trpc.integrations.githubUpdateIssue.mutationOptions({
      onSuccess: () => void queryClient.invalidateQueries(trpc.integrations.pathFilter()),
      onError: (error) =>
        toast.add({ title: 'Could not update pull request', description: error.message }),
    }),
  );

  if (pull.isPending) return <Skeleton className="m-3 h-32 w-auto" />;
  if (pull.isError) return <PanelError title="Could not load pull request" error={pull.error} />;
  const data = pull.data;
  const checksPassed = data.checks.filter((check) => check.conclusion === 'success').length;

  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col">
      <BackBar fullName={fullName} tab="pulls" navigate={navigate}>
        <StateBadge state={data.merged ? 'merged' : data.state} draft={data.draft} />
        {data.state === 'open' && !data.merged ? (
          <span className="ml-auto flex items-center gap-1.5">
            <select
              aria-label="Merge method"
              className={selectClassName}
              value={mergeMethod}
              onChange={(event) => setMergeMethod(event.target.value as typeof mergeMethod)}
            >
              <option value="merge">Merge commit</option>
              <option value="squash">Squash</option>
              <option value="rebase">Rebase</option>
            </select>
            <Button
              size="sm"
              className="h-7"
              disabled={merge.isPending || data.draft || data.mergeable === false}
              onClick={() => merge.mutate({ owner, repo, number, method: mergeMethod })}
            >
              <GitMerge className="size-3.5" /> Merge
            </Button>
            <Button
              size="sm"
              variant="outline"
              className="h-7"
              disabled={update.isPending}
              onClick={() => update.mutate({ owner, repo, number, state: 'closed' })}
            >
              Close
            </Button>
          </span>
        ) : null}
      </BackBar>
      <div className="flex items-center gap-1 px-3 pt-2">
        {(
          [
            ['conversation', 'Conversation'],
            ['files', `Files (${data.changedFiles})`],
            ['checks', `Checks (${checksPassed}/${data.checks.length})`],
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
              <UserChip user={data.author} /> {data.headRef} → {data.baseRef} · {data.commits}{' '}
              commits · <span className="text-success">+{data.additions}</span>{' '}
              <span className="text-destructive">−{data.deletions}</span>
              <LabelChips labels={data.labels} />
              {data.requestedReviewers.length ? (
                <span className="flex items-center gap-1">
                  reviewers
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
                  {queued.length} inline {queued.length === 1 ? 'comment' : 'comments'} queued. Open
                  the Conversation section to start and submit the pending review.
                </p>
              ) : null}
              {data.files.map((file) => (
                <div
                  key={file.filename}
                  className="grid gap-0 overflow-hidden rounded-md border border-border"
                >
                  <div className="flex min-w-0 items-center gap-2 border-b border-border bg-muted/40 px-3 py-1.5 text-xs">
                    <FileDiff className="size-3.5 shrink-0" />
                    <span className="min-w-0 truncate font-mono">{file.filename}</span>
                    <Badge variant="outline">{file.status}</Badge>
                    <span className="ml-auto shrink-0">
                      <span className="text-success">+{file.additions}</span>{' '}
                      <span className="text-destructive">−{file.deletions}</span>
                    </span>
                  </div>
                  {file.patch ? (
                    <pre className="max-h-96 overflow-auto px-3 py-2 font-mono text-[11px] leading-relaxed">
                      {file.patch
                        .split('\n')
                        .map((line, index) => ({ line, key: `${file.filename}:${index}` }))
                        .map(({ line, key }) => (
                          <div
                            key={key}
                            className={cn(
                              line.startsWith('+') && !line.startsWith('+++') && 'bg-success/10',
                              line.startsWith('-') &&
                                !line.startsWith('---') &&
                                'bg-destructive/10',
                              line.startsWith('@@') && 'text-info',
                            )}
                          >
                            {line || ' '}
                          </div>
                        ))}
                    </pre>
                  ) : (
                    <p className="px-3 py-2 text-xs text-muted-foreground">
                      Patch too large or binary.
                    </p>
                  )}
                  <InlineCommentForm
                    path={file.filename}
                    onQueue={(comment) => setQueued((current) => [...current, comment])}
                  />
                </div>
              ))}
            </>
          ) : data.checks.length === 0 ? (
            <p className="text-sm text-muted-foreground">No checks reported for this commit.</p>
          ) : (
            data.checks.map((check) => (
              <div key={check.id} className="flex items-center gap-2 text-sm">
                {check.status !== 'completed' ? (
                  <LoaderCircle className="size-4 animate-spin text-warning" />
                ) : check.conclusion === 'success' ? (
                  <CheckCircle2 className="size-4 text-success" />
                ) : (
                  <XCircle className="size-4 text-destructive" />
                )}
                <span className="min-w-0 truncate">{check.name}</span>
                <Badge variant="outline" className="ml-auto">
                  {check.conclusion ?? check.status}
                </Badge>
              </div>
            ))
          )}
        </div>
      </ScrollArea>
    </div>
  );
}

export function FileDetail({
  fullName,
  path,
  refName,
  navigate,
}: {
  fullName: string;
  path: string;
  refName?: string;
  navigate: (route: GitHubRoute) => void;
}) {
  const trpc = useTRPC();
  const { owner, repo } = splitRepo(fullName);
  const file = useQuery(
    trpc.integrations.githubRepoContents.queryOptions({ owner, repo, path, ref: refName }),
  );
  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col">
      <BackBar fullName={fullName} tab="files" navigate={navigate}>
        <span className="min-w-0 truncate font-mono">{path}</span>
        {refName ? <Badge variant="outline">{refName}</Badge> : null}
      </BackBar>
      <ScrollArea className="min-h-0 min-w-0 flex-1">
        <div className="px-3 py-3">
          {file.isPending ? (
            <Skeleton className="h-32 w-full" />
          ) : file.isError ? (
            <PanelError title="Could not load file" error={file.error} />
          ) : file.data.kind !== 'file' ? (
            <p className="text-sm text-muted-foreground">This path is a directory.</p>
          ) : file.data.binary ? (
            <p className="text-sm text-muted-foreground">
              Binary file ({file.data.size} B). Download it from the repository releases or clone
              the repository to inspect it locally.
            </p>
          ) : path.toLowerCase().endsWith('.md') ? (
            <MarkdownBody text={file.data.text ?? ''} />
          ) : (
            <>
              {file.data.truncated ? (
                <p className="mb-2 text-xs text-muted-foreground">
                  Showing the first 512 KiB of {file.data.size} B.
                </p>
              ) : null}
              <pre className="overflow-auto rounded-md border border-border bg-muted/30 px-3 py-2 font-mono text-xs leading-relaxed">
                {file.data.text}
              </pre>
            </>
          )}
        </div>
      </ScrollArea>
    </div>
  );
}

export function Notifications({ navigate }: { navigate: (route: GitHubRoute) => void }) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const [all, setAll] = useState(false);
  const notifications = useQuery(
    trpc.integrations.githubNotifications.queryOptions({ all, perPage: 100 }),
  );
  const invalidate = () => void queryClient.invalidateQueries(trpc.integrations.pathFilter());
  const markRead = useMutation(
    trpc.integrations.githubMarkNotificationRead.mutationOptions({ onSuccess: invalidate }),
  );
  const markAll = useMutation(
    trpc.integrations.githubMarkAllNotificationsRead.mutationOptions({
      onSuccess: () => {
        toast.add({ title: 'All notifications marked read' });
        invalidate();
      },
    }),
  );

  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col">
      <div className="flex items-center gap-2 px-3 pt-3">
        <h2 className="text-base font-semibold">Notifications</h2>
        <label className="flex items-center gap-1 text-xs text-muted-foreground">
          <input type="checkbox" checked={all} onChange={(event) => setAll(event.target.checked)} />
          Include read
        </label>
        <Button
          size="sm"
          variant="outline"
          className="ml-auto h-7"
          disabled={markAll.isPending}
          onClick={() => markAll.mutate()}
        >
          Mark all read
        </Button>
      </div>
      <ScrollArea className="min-h-0 min-w-0 flex-1">
        <div className="grid gap-0.5 p-2">
          {notifications.isPending ? (
            <Skeleton className="h-24 w-full" />
          ) : notifications.isError ? (
            <PanelError title="Could not load notifications" error={notifications.error} />
          ) : notifications.data.items.length === 0 ? (
            <p className="px-2 py-2 text-sm text-muted-foreground">
              {all ? 'No notifications.' : 'All caught up — no unread notifications.'}
            </p>
          ) : (
            notifications.data.items.map((item) => (
              <button
                key={item.id}
                type="button"
                className={cn(
                  'flex min-w-0 items-start gap-2 rounded-md px-2 py-2 text-left hover:bg-accent',
                  item.unread && 'bg-accent/50',
                )}
                onClick={() => {
                  if (item.unread) markRead.mutate({ threadId: item.id });
                  navigate(notificationRoute(item));
                }}
              >
                {item.subjectType === 'PullRequest' ? (
                  <GitPullRequest className="mt-0.5 size-4 shrink-0 text-(--terminal-magenta)" />
                ) : (
                  <CircleDot className="mt-0.5 size-4 shrink-0 text-success" />
                )}
                <span className="min-w-0 flex-1">
                  <span
                    className={cn(
                      'block truncate text-sm',
                      item.unread ? 'font-semibold' : 'font-medium',
                    )}
                  >
                    {item.subjectTitle}
                  </span>
                  <span className="text-xs text-muted-foreground">
                    {item.repoFullName} · {item.reason.replaceAll('_', ' ')} ·{' '}
                    {relativeTime(item.updatedAt)}
                  </span>
                </span>
                {item.unread ? (
                  <span className="mt-1.5 size-2 shrink-0 rounded-full bg-info" />
                ) : null}
              </button>
            ))
          )}
        </div>
      </ScrollArea>
    </div>
  );
}

function notificationRoute(item: {
  subjectType: string;
  subjectUrl: string | null;
  repoFullName: string;
}): GitHubRoute {
  const number = Number(item.subjectUrl?.split('/').pop());
  if (Number.isInteger(number) && number > 0) {
    if (item.subjectType === 'PullRequest')
      return { kind: 'pull', repo: item.repoFullName, number };
    if (item.subjectType === 'Issue') return { kind: 'issue', repo: item.repoFullName, number };
  }
  return { kind: 'repo', repo: item.repoFullName, tab: 'overview' };
}
