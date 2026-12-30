<<<<<<<< HEAD:plugins/forge/components/github/discussions/discussions-tab.tsx
import { useMutation, useQuery } from '@tanstack/react-query';
import { cn } from 'cn';
import { ArrowUp, CheckCircle2, MessageSquare, Plus } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { focusFormField } from '@/components/focus-form-field';
import { FormErrorSummary } from '@/components/form-error-summary';
import { PanelError } from '@/components/panel-error';
import { RequiredMark } from '@/components/required-mark';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
========
/** Part 1 of 2 — split from ../discussions.tsx; entry re-exports all parts. */

import {
  FormErrorSummary,
  focusFormField,
  RequiredMark,
} from '@dockflow/lib/components/FormErrorSummary';
import { PanelError } from '@dockflow/lib/components/PanelStates';
import { Badge } from '@dockflow/lib/components/ui/badge';
import { Button } from '@dockflow/lib/components/ui/button';
>>>>>>>> origin/agent/strangler-database:plugins/forge/components/github/discussions/part-01.tsx
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
<<<<<<<< HEAD:plugins/forge/components/github/discussions/discussions-tab.tsx
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Skeleton } from '@/components/ui/skeleton';
import { Textarea } from '@/components/ui/textarea';
import { toast } from '@/components/ui/toast';
import { collectFormErrors } from '@/lib/form-errors/collect-form-errors';
import type { GitHubRoute } from '@/lib/github-route';
import { useTRPC } from '@/lib/trpc';
import { githubErrorToast } from '../github-error-toast';
import { relativeTime } from '../relative-time';
import { selectClassName } from '../shared';
import { splitRepo } from '../split-repo';
import { useInvalidateGitHub } from '../use-invalidate-git-hub';
import { UserChip } from '../user-chip';
import { categoryLabel } from './category-label';
========
} from '@dockflow/lib/components/ui/dialog';
import { Input } from '@dockflow/lib/components/ui/input';
import { ScrollArea } from '@dockflow/lib/components/ui/scroll-area';
import { Skeleton } from '@dockflow/lib/components/ui/skeleton';
import { Textarea } from '@dockflow/lib/components/ui/textarea';
import { toast } from '@dockflow/lib/components/ui/toast';
import { collectFormErrors } from '@dockflow/lib/form-errors/collect-form-errors';
import { useMutation, useQuery } from '@tanstack/react-query';
import { cn } from 'cn';
import { ArrowUp, CheckCircle2, MessageSquare, Plus } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { GitHubRoute } from '../../../functions/github-route';
import { getForgeHost } from '../../forge-host/get-forge-host';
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
>>>>>>>> origin/agent/strangler-database:plugins/forge/components/github/discussions/part-01.tsx

export function DiscussionsTab({
  fullName,
  navigate,
}: {
  fullName: string;
  navigate: (route: GitHubRoute) => void;
}) {
  const { t } = useTranslation();
  const trpc = getForgeHost().useForgeApi();
  const invalidate = useInvalidateGitHub();
  const { owner, repo } = splitRepo(fullName);
  const [categoryId, setCategoryId] = useState<string | undefined>(undefined);
  const [createOpen, setCreateOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [createCategoryId, setCreateCategoryId] = useState('');
  const [createSubmitted, setCreateSubmitted] = useState(false);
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
  const validateCreate = () =>
    collectFormErrors([
      {
        fieldId: 'github-discussion-category',
        label: t('repository.discussion.category'),
        message: effectiveCreateCategory ? null : t('formFieldRequired'),
      },
      {
        fieldId: 'github-discussion-title',
        label: t('repository.discussion.discussionTitle'),
        message: title.trim() ? null : t('formFieldRequired'),
      },
      {
        fieldId: 'github-discussion-body',
        label: t('repository.discussion.body'),
        message: body.trim() ? null : t('formFieldRequired'),
      },
    ]);
  const createErrors = createSubmitted ? validateCreate() : [];
  const categoryError = createErrors.find((e) => e.fieldId === 'github-discussion-category');
  const titleError = createErrors.find((e) => e.fieldId === 'github-discussion-title');
  const bodyError = createErrors.find((e) => e.fieldId === 'github-discussion-body');
  const submitCreate = () => {
    setCreateSubmitted(true);
    const first = validateCreate()[0];
    if (first) {
      focusFormField(first.fieldId);
      return;
    }
    create.mutate({
      repositoryId: data.repositoryId,
      categoryId: effectiveCreateCategory,
      title: title.trim(),
      body: body.trim(),
    });
  };

  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col">
      <div className="flex flex-wrap items-center gap-1 px-3 pt-2">
        <Button
          variant="secondary"
          size="sm"
          type="button"
          data-highlight-active={!categoryId || undefined}
          aria-pressed={!categoryId}
          onClick={() => setCategoryId(undefined)}
          className={cn(
            'rounded-md px-2 py-1 text-xs hover:bg-accent',
            !categoryId ? 'font-medium' : 'text-muted-foreground',
          )}
        >
          {t('repository.discussion.allCategories')}
        </Button>
        {data.categories.map((category) => (
          <Button
            variant="secondary"
            size="sm"
            key={category.id}
            type="button"
            data-highlight-active={categoryId === category.id || undefined}
            aria-pressed={categoryId === category.id}
            onClick={() => setCategoryId(category.id)}
            className={cn(
              'rounded-md px-2 py-1 text-xs hover:bg-accent',
              categoryId === category.id ? 'font-medium' : 'text-muted-foreground',
            )}
          >
            {category.emoji ? `${category.emoji} ` : ''}
            {category.name}
          </Button>
        ))}
        <Button
          size="sm"
          className="ms-auto h-7"
          disabled={data.categories.length === 0}
          onClick={() => {
            setCreateSubmitted(false);
            setCreateOpen(true);
          }}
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
              <Button
                variant="ghost"
                size="default"
                key={item.id}
                type="button"
                className="flex min-w-0 items-start gap-2 rounded-md px-2 py-2 text-start hover:bg-accent"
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
              </Button>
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
            <FormErrorSummary errors={createErrors} />
            <span className="grid gap-1">
              <label htmlFor="github-discussion-category" className="text-xs text-muted-foreground">
                {t('repository.discussion.category')}
                <RequiredMark />
              </label>
              <select
                id="github-discussion-category"
                className={cn(selectClassName, 'h-8 w-fit')}
                value={effectiveCreateCategory}
                onChange={(event) => setCreateCategoryId(event.target.value)}
                aria-required="true"
                aria-invalid={!!categoryError}
                aria-describedby={categoryError ? 'github-discussion-category-error' : undefined}
              >
                {data.categories.map((category) => (
                  <option key={category.id} value={category.id}>
                    {category.emoji ? `${category.emoji} ` : ''}
                    {category.name}
                    {category.isAnswerable ? ' (Q&A)' : ''}
                  </option>
                ))}
              </select>
              {categoryError ? (
                <span id="github-discussion-category-error" className="text-xs text-destructive">
                  {categoryError.message}
                </span>
              ) : null}
            </span>
            <span className="grid gap-1">
              <label htmlFor="github-discussion-title" className="text-xs text-muted-foreground">
                {t('repository.discussion.discussionTitle')}
                <RequiredMark />
              </label>
              <Input
                id="github-discussion-title"
                value={title}
                onChange={(event) => setTitle(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter') {
                    event.preventDefault();
                    submitCreate();
                  }
                }}
                placeholder={t('repository.discussion.title')}
                aria-required="true"
                aria-invalid={!!titleError}
                aria-describedby={titleError ? 'github-discussion-title-error' : undefined}
              />
              {titleError ? (
                <span id="github-discussion-title-error" className="text-xs text-destructive">
                  {titleError.message}
                </span>
              ) : null}
            </span>
            <span className="grid gap-1">
              <label htmlFor="github-discussion-body" className="text-xs text-muted-foreground">
                {t('repository.discussion.body')}
                <RequiredMark />
              </label>
              <Textarea
                id="github-discussion-body"
                value={body}
                onChange={(event) => setBody(event.target.value)}
                onKeyDown={(event) => {
                  if ((event.metaKey || event.ctrlKey) && event.key === 'Enter') {
                    event.preventDefault();
                    submitCreate();
                  }
                }}
                placeholder={t('repository.discussion.startPlaceholder')}
                rows={6}
                aria-required="true"
                aria-invalid={!!bodyError}
                aria-describedby={bodyError ? 'github-discussion-body-error' : undefined}
              />
              {bodyError ? (
                <span id="github-discussion-body-error" className="text-xs text-destructive">
                  {bodyError.message}
                </span>
              ) : null}
            </span>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setCreateOpen(false)}>
              {t('repository.cancel')}
            </Button>
            <Button disabled={create.isPending} onClick={submitCreate}>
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
