/** Part 1 of 2 — split from ../discussions.tsx; entry re-exports all parts. */
import { useMutation, useQuery } from '@tanstack/react-query';
import { cn } from 'cn';
import { ArrowUp, CheckCircle2, MessageSquare, Plus } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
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
  githubErrorToast,
  relativeTime,
  selectClassName,
  splitRepo,
  UserChip,
  useInvalidateGitHub,
} from '../shared';

export function categoryLabel(category: unknown): string {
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
  const { t } = useTranslation();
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
        toast.add({ title: t('repository.discussion.created', { number: data.number }) });
        invalidate();
        setCreateOpen(false);
        setTitle('');
        setBody('');
        navigate({ kind: 'discussion', repo: fullName, number: data.number });
      },
      onError: githubErrorToast(t('repository.discussion.couldNotCreate')),
    }),
  );

  if (discussions.isPending) return <Skeleton className="m-3 h-24 w-auto" />;
  if (discussions.isError)
    return (
      <PanelError
        title={t('repository.discussion.couldNotLoadDiscussions')}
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
          {t('repository.discussion.allCategories')}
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
          <Plus className="size-3.5" /> {t('repository.discussion.newDiscussion')}
        </Button>
      </div>
      <ScrollArea className="min-h-0 min-w-0 flex-1">
        <div className="grid gap-0.5 p-2">
          {data.items.length === 0 ? (
            <p className="px-2 py-2 text-sm text-muted-foreground">
              {data.categories.length === 0
                ? t('repository.discussion.notEnabled')
                : categoryId
                  ? t('repository.discussion.noneInCategory')
                  : t('repository.discussion.noneYet')}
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
                    item.closed ? 'text-muted-foreground' : 'text-info',
                  )}
                />
                <span className="min-w-0 flex-1">
                  <span className="flex flex-wrap items-center gap-2">
                    <span className="min-w-0 truncate text-sm font-medium">{item.title}</span>
                    {categoryLabel(item.category) ? (
                      <Badge variant="outline">{categoryLabel(item.category)}</Badge>
                    ) : null}
                    {item.answerChosenAt ? (
                      <Badge variant="outline" className="border-success/50 text-success">
                        <CheckCircle2 className="size-3" /> {t('repository.discussion.answered')}
                      </Badge>
                    ) : null}
                    {item.closed ? (
                      <Badge variant="secondary">{t('repository.stateClosed')}</Badge>
                    ) : null}
                  </span>
                  <span className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                    #{item.number} · <UserChip user={item.author} /> ·{' '}
                    {relativeTime(item.updatedAt)} ·{' '}
                    {t('repository.discussion.commentsCount', { count: item.comments })}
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
            <DialogTitle>{t('repository.discussion.newDiscussion')}</DialogTitle>
          </DialogHeader>
          <div className="grid gap-2">
            <select
              aria-label={t('repository.discussion.category')}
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
              placeholder={t('repository.discussion.title')}
              aria-label={t('repository.discussion.discussionTitle')}
            />
            <Textarea
              value={body}
              onChange={(event) => setBody(event.target.value)}
              placeholder={t('repository.discussion.startPlaceholder')}
              aria-label={t('repository.discussion.body')}
              rows={6}
            />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setCreateOpen(false)}>
              {t('repository.cancel')}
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
              {create.isPending
                ? t('repository.creating')
                : t('repository.discussion.startDiscussion')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
