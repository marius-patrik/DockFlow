import { FormErrorSummary, focusFormField } from '@dockflow/lib/components/FormErrorSummary';
import { PanelError } from '@dockflow/lib/components/PanelStates';
import { Badge } from '@dockflow/lib/components/ui/badge';
import { Button } from '@dockflow/lib/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@dockflow/lib/components/ui/dialog';
import { Input } from '@dockflow/lib/components/ui/input';
import { Label } from '@dockflow/lib/components/ui/label';
import { ScrollArea } from '@dockflow/lib/components/ui/scroll-area';
import { Skeleton } from '@dockflow/lib/components/ui/skeleton';
import { toast } from '@dockflow/lib/components/ui/toast';
import { useTRPC } from '@dockflow/sdk/trpc';
import { useMutation, useQuery } from '@tanstack/react-query';
import { Code2, Lock, MessageSquare, Plus } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { gistDraftErrors } from '../../functions/github-gist-draft-errors';
import type { GitHubRoute } from '../../functions/github-route';
import type { FileDraft, GistFilter } from './gists';
import { FilesEditor } from './gists-files-editor';
import { newDraft } from './gists-new-draft';
import { githubErrorToast } from './github-error-toast';
import { relativeTime } from './relative-time';
import { ToggleChips } from './toggle-chips';
import { useInvalidateGitHub } from './use-invalidate-git-hub';
import { UserChip } from './user-chip';

function CreateGistDialog({
  open,
  onClose,
  navigate,
}: {
  open: boolean;
  onClose: () => void;
  navigate: (route: GitHubRoute) => void;
}) {
  const { t } = useTranslation();
  const trpc = useTRPC();
  const invalidate = useInvalidateGitHub();
  const [description, setDescription] = useState('');
  const [isPublic, setIsPublic] = useState(true);
  const [files, setFiles] = useState<FileDraft[]>(() => [newDraft()]);
  const [errors, setErrors] = useState<ReturnType<typeof gistDraftErrors>>([]);
  const create = useMutation(
    trpc.integrations.githubCreateGist.mutationOptions({
      onSuccess: (data) => {
        toast.add({ title: t('repository.gist.created') });
        invalidate();
        onClose();
        navigate(data.id ? { kind: 'gist', id: data.id } : { kind: 'gists' });
      },
      onError: githubErrorToast(t('repository.gist.couldNotCreate')),
    }),
  );
  const submit = () => {
    const nextErrors = gistDraftErrors(files, {
      filenameLabel: t('repository.gist.filename'),
      contentLabel: t('repository.gist.fileContent'),
      required: t('formFieldRequired'),
      duplicate: t('repository.gist.duplicateFilename'),
    });
    setErrors(nextErrors);
    if (nextErrors[0]) {
      focusFormField(nextErrors[0].fieldId);
      return;
    }
    create.mutate({
      description: description.trim(),
      public: isPublic,
      files: files.map((file) => ({
        filename: file.filename.trim(),
        content: file.content,
      })),
    });
  };
  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
      <DialogContent className="max-h-[85vh] max-w-2xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{t('repository.gist.newGist')}</DialogTitle>
        </DialogHeader>
        <div className="grid gap-2">
          <FormErrorSummary errors={errors} />
          <div className="grid gap-1">
            <Label htmlFor="gist-description" className="text-xs">
              {t('repository.description')} ({t('formOptional')})
            </Label>
            <Input
              id="gist-description"
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              placeholder={t('repository.gist.descriptionOptional')}
            />
          </div>
          <FilesEditor files={files} onChange={setFiles} errors={errors} />
          <label className="flex items-center gap-1.5 text-xs text-muted-foreground">
            <input
              type="checkbox"
              checked={isPublic}
              onChange={(event) => setIsPublic(event.target.checked)}
            />
            {t('repository.gist.publicGistNote')}
          </label>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            {t('repository.cancel')}
          </Button>
          <Button disabled={create.isPending} onClick={submit}>
            {create.isPending
              ? t('repository.creating')
              : isPublic
                ? t('repository.gist.createPublic')
                : t('repository.gist.createSecret')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function GistList({ navigate }: { navigate: (route: GitHubRoute) => void }) {
  const { t } = useTranslation();
  const trpc = useTRPC();
  const [filter, setFilter] = useState<GistFilter>('own');
  const [search, setSearch] = useState('');
  const [createOpen, setCreateOpen] = useState(false);
  const gists = useQuery(trpc.integrations.githubGists.queryOptions({ filter }));
  const items = useMemo(() => {
    const query = search.trim().toLowerCase();
    if (!query) return gists.data?.items ?? [];
    return (gists.data?.items ?? []).filter((gist) =>
      [gist.description ?? '', gist.owner?.login ?? '', ...gist.files.map((f) => f.filename)]
        .join(' ')
        .toLowerCase()
        .includes(query),
    );
  }, [gists.data, search]);

  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col">
      <div className="flex flex-wrap items-center gap-2 px-3 pt-3">
        <h2 className="text-base font-semibold">{t('repository.gist.gists')}</h2>
        <ToggleChips
          ariaLabel={t('repository.gist.filterLabel')}
          options={[
            ['own', t('repository.gist.yourGists')],
            ['starred', t('repository.gist.starred')],
          ]}
          value={filter}
          onChange={setFilter}
        />
        <Input
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder={t('repository.gist.filterPlaceholder')}
          aria-label={t('repository.gist.filterGists')}
          className="h-7 w-44"
        />
        <Button size="sm" className="ms-auto h-7" onClick={() => setCreateOpen(true)}>
          <Plus className="size-3.5" /> {t('repository.gist.newGist')}
        </Button>
      </div>
      <ScrollArea className="min-h-0 min-w-0 flex-1">
        <div className="grid gap-0.5 p-2">
          {gists.isPending ? (
            <Skeleton className="h-24 w-full" />
          ) : gists.isError ? (
            <PanelError
              title={t('repository.gist.couldNotLoadGists')}
              error={gists.error}
              onRetry={() => void gists.refetch()}
            />
          ) : items.length === 0 ? (
            <p className="px-2 py-2 text-sm text-muted-foreground">
              {search.trim()
                ? t('repository.gist.noMatch', { query: search.trim() })
                : filter === 'starred'
                  ? t('repository.gist.noStarredYet')
                  : t('repository.gist.noneYet')}
            </p>
          ) : (
            items.map((gist) => (
              <Button
                variant="ghost"
                size="default"
                key={gist.id}
                type="button"
                className="flex min-w-0 items-start gap-2 rounded-md px-2 py-2 text-start hover:bg-accent"
                onClick={() => navigate({ kind: 'gist', id: gist.id })}
              >
                <Code2 className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
                <span className="min-w-0 flex-1">
                  <span className="flex flex-wrap items-center gap-2">
                    <span className="min-w-0 truncate text-sm font-medium">
                      {gist.description?.trim() ||
                        gist.files[0]?.filename ||
                        t('repository.gist.untitled')}
                    </span>
                    {!gist.public ? (
                      <Badge variant="outline">
                        <Lock className="size-3" /> {t('repository.gist.secret')}
                      </Badge>
                    ) : null}
                  </span>
                  <span className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                    <UserChip user={gist.owner} />
                    <span>
                      {t('repository.gist.updatedFiles', {
                        time: relativeTime(gist.updatedAt),
                        count: gist.files.length,
                        files: t(
                          gist.files.length === 1
                            ? 'repository.gist.fileOne'
                            : 'repository.gist.fileMany',
                        ),
                      })}
                    </span>
                    <span className="inline-flex items-center gap-0.5">
                      <MessageSquare className="size-3" /> {gist.comments}
                    </span>
                    <span className="min-w-0 truncate font-mono">
                      {gist.files.map((file) => file.filename).join(', ')}
                    </span>
                  </span>
                </span>
              </Button>
            ))
          )}
        </div>
      </ScrollArea>
      <CreateGistDialog
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        navigate={navigate}
      />
    </div>
  );
}
