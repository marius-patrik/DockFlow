import { useMutation, useQuery } from '@tanstack/react-query';
import { cn } from 'cn';
import { ArrowLeft, ArrowUp, CheckCircle2, MessageSquare, Plus } from 'lucide-react';
import { useState } from 'react';
import { PanelError } from '@/components/PanelStates';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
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
  relativeTime,
  selectClassName,
  splitRepo,
  UserChip,
  useInvalidateGitHub,
} from './shared';

/** Category arrives as a name or a {name, emoji} object depending on source. */
function categoryLabel(category: unknown): string {
  if (typeof category === 'string') return category;
  if (category && typeof category === 'object') {
    const value = category as Record<string, unknown>;
    const name = typeof value.name === 'string' ? value.name : '';
    const emoji = typeof value.emoji === 'string' ? value.emoji : '';
    return [emoji, name].filter(Boolean).join(' ');
  }
  return '';
}

export function DiscussionsTab({
  fullName,
  navigate,
}: {
  fullName: string;
  navigate: (route: GitHubRoute) => void;
}) {
  const trpc = useTRPC();
  const invalidate = useInvalidateGitHub();
  const { owner, repo } = splitRepo(fullName);
  const [categoryId, setCategoryId] = useState<string | undefined>(undefined);
  const [createOpen, setCreateOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [createCategoryId, setCreateCategoryId] = useState('');
  const discussions = useQuery(
    trpc.integrations.githubDiscussions.queryOptions({ owner, repo, categoryId }),
  );
  const create = useMutation(
    trpc.integrations.githubCreateDiscussion.mutationOptions({
      onSuccess: (data) => {
        toast.add({ title: `Discussion #${data.number} created` });
        invalidate();
        setCreateOpen(false);
        setTitle('');
        setBody('');
        navigate({ kind: 'discussion', repo: fullName, number: data.number });
      },
      onError: githubErrorToast('Could not create discussion'),
    }),
  );

  if (discussions.isPending) return <Skeleton className="m-3 h-24 w-auto" />;
  if (discussions.isError)
    return (
      <PanelError
        title="Could not load discussions"
        error={discussions.error}
        onRetry={() => void discussions.refetch()}
      />
    );
  const data = discussions.data;
  const effectiveCreateCategory = createCategoryId || data.categories[0]?.id || '';

  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col">
      <div className="flex flex-wrap items-center gap-1 px-3 pt-2">
        <button
          type="button"
          data-highlight-active={!categoryId || undefined}
          aria-pressed={!categoryId}
          onClick={() => setCategoryId(undefined)}
          className={cn(
            'rounded-md px-2 py-1 text-xs hover:bg-accent',
            !categoryId ? 'bg-accent font-medium text-accent-foreground' : 'text-muted-foreground',
          )}
        >
          All categories
        </button>
        {data.categories.map((category) => (
          <button
            key={category.id}
            type="button"
            data-highlight-active={categoryId === category.id || undefined}
            aria-pressed={categoryId === category.id}
            onClick={() => setCategoryId(category.id)}
            className={cn(
              'rounded-md px-2 py-1 text-xs hover:bg-accent',
              categoryId === category.id
                ? 'bg-accent font-medium text-accent-foreground'
                : 'text-muted-foreground',
            )}
          >
            {category.emoji ? `${category.emoji} ` : ''}
            {category.name}
          </button>
        ))}
        <Button
          size="sm"
          className="ml-auto h-7"
          disabled={data.categories.length === 0}
          onClick={() => setCreateOpen(true)}
        >
          <Plus className="size-3.5" /> New discussion
        </Button>
      </div>
      <ScrollArea className="min-h-0 min-w-0 flex-1">
        <div className="grid gap-0.5 p-2">
          {data.items.length === 0 ? (
            <p className="px-2 py-2 text-sm text-muted-foreground">
              {data.categories.length === 0
                ? 'Discussions are not enabled for this repository.'
                : categoryId
                  ? 'No discussions in this category yet.'
                  : 'No discussions yet. Start the first one.'}
            </p>
          ) : (
            data.items.map((item) => (
              <button
                key={item.id}
                type="button"
                className="flex min-w-0 items-start gap-2 rounded-md px-2 py-2 text-left hover:bg-accent"
                onClick={() =>
                  navigate({ kind: 'discussion', repo: fullName, number: item.number })
                }
              >
                <MessageSquare
                  className={cn(
                    'mt-0.5 size-4 shrink-0',
                    item.closed ? 'text-muted-foreground' : 'text-sky-400',
                  )}
                />
                <span className="min-w-0 flex-1">
                  <span className="flex flex-wrap items-center gap-2">
                    <span className="min-w-0 truncate text-sm font-medium">{item.title}</span>
                    {categoryLabel(item.category) ? (
                      <Badge variant="outline">{categoryLabel(item.category)}</Badge>
                    ) : null}
                    {item.answerChosenAt ? (
                      <Badge variant="outline" className="border-green-500/50 text-green-500">
                        <CheckCircle2 className="size-3" /> answered
                      </Badge>
                    ) : null}
                    {item.closed ? <Badge variant="secondary">closed</Badge> : null}
                  </span>
                  <span className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                    #{item.number} · <UserChip user={item.author} /> ·{' '}
                    {relativeTime(item.updatedAt)} · {item.comments} comments
                    <span className="inline-flex items-center gap-0.5">
                      <ArrowUp className="size-3" /> {item.upvotes}
                    </span>
                  </span>
                </span>
              </button>
            ))
          )}
        </div>
      </ScrollArea>

      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>New discussion</DialogTitle>
          </DialogHeader>
          <div className="grid gap-2">
            <select
              aria-label="Discussion category"
              className={cn(selectClassName, 'h-8 w-fit')}
              value={effectiveCreateCategory}
              onChange={(event) => setCreateCategoryId(event.target.value)}
            >
              {data.categories.map((category) => (
                <option key={category.id} value={category.id}>
                  {category.emoji ? `${category.emoji} ` : ''}
                  {category.name}
                  {category.isAnswerable ? ' (Q&A)' : ''}
                </option>
              ))}
            </select>
            <Input
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              placeholder="Title"
              aria-label="Discussion title"
            />
            <Textarea
              value={body}
              onChange={(event) => setBody(event.target.value)}
              placeholder="Start the discussion… (markdown supported)"
              aria-label="Discussion body"
              rows={6}
            />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setCreateOpen(false)}>
              Cancel
            </Button>
            <Button
              disabled={
                !title.trim() || !body.trim() || !effectiveCreateCategory || create.isPending
              }
              onClick={() =>
                create.mutate({
                  repositoryId: data.repositoryId,
                  categoryId: effectiveCreateCategory,
                  title: title.trim(),
                  body: body.trim(),
                })
              }
            >
              {create.isPending ? 'Creating…' : 'Start discussion'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

export function DiscussionDetail({
  fullName,
  number,
  navigate,
}: {
  fullName: string;
  number: number;
  navigate: (route: GitHubRoute) => void;
}) {
  const trpc = useTRPC();
  const invalidate = useInvalidateGitHub();
  const { owner, repo } = splitRepo(fullName);
  const [editing, setEditing] = useState(false);
  const [draftTitle, setDraftTitle] = useState('');
  const [draftBody, setDraftBody] = useState('');
  const [replyTo, setReplyTo] = useState<string | null>(null);
  const discussion = useQuery(
    trpc.integrations.githubDiscussion.queryOptions({ owner, repo, number }),
  );
  const comment = useMutation(
    trpc.integrations.githubCommentDiscussion.mutationOptions({
      onSuccess: () => {
        setReplyTo(null);
        invalidate();
      },
      onError: githubErrorToast('Could not post comment'),
    }),
  );
  const markAnswer = useMutation(
    trpc.integrations.githubMarkDiscussionAnswer.mutationOptions({
      onSuccess: (_data, variables) => {
        toast.add({ title: variables.unmark ? 'Answer unmarked' : 'Marked as answer' });
        invalidate();
      },
      onError: githubErrorToast('Could not update answer'),
    }),
  );
  const update = useMutation(
    trpc.integrations.githubUpdateDiscussion.mutationOptions({
      onSuccess: () => {
        toast.add({ title: 'Discussion updated' });
        setEditing(false);
        invalidate();
      },
      onError: githubErrorToast('Could not update discussion'),
    }),
  );

  if (discussion.isPending) return <Skeleton className="m-3 h-32 w-auto" />;
  if (discussion.isError)
    return (
      <PanelError
        title="Could not load discussion"
        error={discussion.error}
        onRetry={() => void discussion.refetch()}
      />
    );
  const data = discussion.data;

  const answerButton = (commentId: string, isAnswer: boolean) => (
    <Button
      size="sm"
      variant="ghost"
      className={cn('h-7 px-1.5', isAnswer && 'text-green-500')}
      disabled={markAnswer.isPending}
      onClick={() => markAnswer.mutate({ commentId, unmark: isAnswer || undefined })}
    >
      <CheckCircle2 className="size-3.5" /> {isAnswer ? 'Answer — unmark' : 'Mark as answer'}
    </Button>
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
        {data.closed ? <Badge variant="secondary">closed</Badge> : null}
        {!editing ? (
          <Button
            size="sm"
            variant="outline"
            className="ml-auto h-7"
            onClick={() => {
              setDraftTitle(data.title);
              setDraftBody(data.body);
              setEditing(true);
            }}
          >
            Edit
          </Button>
        ) : null}
      </div>
      <ScrollArea className="min-h-0 min-w-0 flex-1">
        <div className="grid gap-3 px-3 py-3">
          {editing ? (
            <div className="grid gap-2 rounded-md border border-border p-3">
              <Input
                value={draftTitle}
                onChange={(event) => setDraftTitle(event.target.value)}
                aria-label="Discussion title"
              />
              <Textarea
                value={draftBody}
                onChange={(event) => setDraftBody(event.target.value)}
                aria-label="Discussion body"
                rows={6}
              />
              <span className="flex justify-end gap-1.5">
                <Button size="sm" variant="outline" onClick={() => setEditing(false)}>
                  Cancel
                </Button>
                <Button
                  size="sm"
                  disabled={!draftTitle.trim() || update.isPending}
                  onClick={() =>
                    update.mutate({
                      discussionId: data.id,
                      title: draftTitle.trim(),
                      body: draftBody,
                    })
                  }
                >
                  {update.isPending ? 'Saving…' : 'Save changes'}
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
                <UserChip user={data.author} /> started {relativeTime(data.createdAt)}
                {categoryLabel(data.category) ? (
                  <Badge variant="outline">{categoryLabel(data.category)}</Badge>
                ) : null}
                <span className="inline-flex items-center gap-0.5">
                  <ArrowUp className="size-3" /> {data.upvotes}
                </span>
              </span>
            </div>
          )}
          {!editing ? (
            <CommentCard author={data.author} createdAt={data.createdAt} body={data.body} />
          ) : null}

          {data.comments.map((item) => (
            <div key={item.id} className="grid gap-2">
              <div
                className={cn(
                  'grid gap-1',
                  item.isAnswer && 'rounded-md border border-green-500/40 p-1',
                )}
              >
                <CommentCard author={item.author} createdAt={item.createdAt} body={item.body} />
                <span className="flex flex-wrap items-center gap-1 text-xs text-muted-foreground">
                  <span className="inline-flex items-center gap-0.5 px-1">
                    <ArrowUp className="size-3" /> {item.upvotes}
                  </span>
                  {answerButton(item.id, item.isAnswer)}
                  <Button
                    size="sm"
                    variant="ghost"
                    className="h-7 px-1.5"
                    onClick={() => setReplyTo(replyTo === item.id ? null : item.id)}
                  >
                    Reply
                  </Button>
                </span>
              </div>
              {item.replies.map((reply) => (
                <div key={reply.id} className="ml-6 grid gap-1 border-l border-border pl-3">
                  <CommentCard
                    author={reply.author}
                    createdAt={reply.createdAt}
                    body={reply.body}
                  />
                  <span>{answerButton(reply.id, reply.isAnswer)}</span>
                </div>
              ))}
              {replyTo === item.id ? (
                <div className="ml-6 border-l border-border pl-3">
                  <CommentComposer
                    pending={comment.isPending}
                    placeholder="Write a reply… (markdown supported)"
                    onSubmit={(body) =>
                      comment.mutate({ discussionId: data.id, body, replyToId: item.id })
                    }
                  />
                </div>
              ) : null}
            </div>
          ))}
          {data.comments.length === 0 ? (
            <p className="text-sm text-muted-foreground">No comments yet. Join the discussion.</p>
          ) : null}
          <CommentComposer
            pending={comment.isPending}
            placeholder="Add to the discussion… (markdown supported)"
            onSubmit={(body) => comment.mutate({ discussionId: data.id, body })}
          />
        </div>
      </ScrollArea>
    </div>
  );
}
