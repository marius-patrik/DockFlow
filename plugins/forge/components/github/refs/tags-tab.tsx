import { ChoiceSelect } from '@dockflow/lib/components/choice-select';
import { PanelError } from '@dockflow/lib/components/PanelStates';
import { Button } from '@dockflow/lib/components/ui/button';
import { Input } from '@dockflow/lib/components/ui/input';
import { ScrollArea } from '@dockflow/lib/components/ui/scroll-area';
import { Skeleton } from '@dockflow/lib/components/ui/skeleton';
import { toast } from '@dockflow/lib/components/ui/toast';
import { requestConfirm } from '@dockflow/lib/confirm/request-confirm';
import { useTRPC } from '@dockflow/lib/trpc';
import { useMutation, useQuery } from '@tanstack/react-query';
import { Plus, Tag, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { selectClassName } from '../shared';
import { splitRepo } from '../split-repo';
import { requestFailed } from './request-failed';
import { useInvalidate } from './use-invalidate';

export function TagsTab({ fullName }: { fullName: string }) {
  const { t } = useTranslation();
  const onError = requestFailed(t);
  const trpc = useTRPC();
  const invalidate = useInvalidate();
  const base = splitRepo(fullName);
  const tags = useQuery(trpc.integrations.githubTags.queryOptions(base));
  const branches = useQuery(trpc.integrations.githubBranches.queryOptions(base));
  const [name, setName] = useState('');
  const [sha, setSha] = useState('');
  const [message, setMessage] = useState('');
  const create = useMutation(
    trpc.integrations.githubCreateTag.mutationOptions({
      onSuccess: () => {
        setName('');
        setMessage('');
        invalidate();
        toast.add({ title: t('repository.refs.tagCreated') });
      },
      onError,
    }),
  );
  const remove = useMutation(
    trpc.integrations.githubDeleteTag.mutationOptions({ onSuccess: invalidate, onError }),
  );
  if (tags.isPending) return <Skeleton className="m-3 h-24" />;
  if (tags.isError)
    return <PanelError title={t('repository.refs.couldNotLoadTags')} error={tags.error} />;
  return (
    <ScrollArea className="h-full min-w-0">
      <div className="grid gap-3 p-3">
        <form
          className="flex flex-wrap items-center gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            const target = sha || branches.data?.[0]?.sha;
            if (name.trim() && target)
              create.mutate({
                ...base,
                tag: name.trim(),
                sha: target,
                message: message.trim() || undefined,
              });
          }}
        >
          <Input
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder={t('repository.refs.tagName')}
            className="h-8 w-44"
            aria-label={t('repository.refs.tagNameAria')}
          />
          <ChoiceSelect
            aria-label={t('repository.refs.tagTargetBranch')}
            className={selectClassName}
            value={sha}
            onValueChange={(event) => setSha(event)}
          >
            <option value="">{t('repository.refs.branchHead')}</option>
            {(branches.data ?? []).map((branch) => (
              <option key={branch.name} value={branch.sha}>
                {branch.name}
              </option>
            ))}
          </ChoiceSelect>
          <Input
            value={message}
            onChange={(event) => setMessage(event.target.value)}
            placeholder={t('repository.refs.annotationOptional')}
            className="h-8 w-52"
            aria-label={t('repository.refs.tagAnnotation')}
          />
          <Button size="sm" type="submit" disabled={create.isPending}>
            <Plus className="size-3.5" /> {t('repository.refs.createTag')}
          </Button>
        </form>
        <div className="grid gap-0.5">
          {tags.data.items.map((tag) => (
            <div
              key={tag.name}
              className="flex min-w-0 items-center gap-2 rounded-md px-2 py-1.5 text-sm hover:bg-accent"
            >
              <Tag className="size-4 shrink-0 text-muted-foreground" />
              <span className="min-w-0 truncate font-medium">{tag.name}</span>
              <span className="font-mono text-caption text-muted-foreground">
                {tag.sha.slice(0, 7)}
              </span>
              <Button
                size="sm"
                variant="ghost"
                className="ms-auto"
                aria-label={t('repository.refs.deleteTagAria', { tag: tag.name })}
                onClick={async () => {
                  if (
                    await requestConfirm({
                      title: t('repository.refs.deleteTagConfirm', { tag: tag.name }),
                      actionLabel: t('repository.refs.deleteTagAria', { tag: tag.name }),
                      destructive: true,
                    })
                  )
                    remove.mutate({ ...base, tag: tag.name });
                }}
              >
                <Trash2 className="size-3.5" />
              </Button>
            </div>
          ))}
          {tags.data.items.length === 0 ? (
            <p className="px-2 text-sm text-muted-foreground">{t('repository.refs.noTags')}</p>
          ) : null}
        </div>
      </div>
    </ScrollArea>
  );
}
