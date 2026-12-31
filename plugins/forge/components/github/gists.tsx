import { writeClipboardText } from '@dockflow/lib/clipboard';
import {
  FormErrorSummary,
  focusFormField,
  RequiredMark,
} from '@dockflow/lib/components/FormErrorSummary';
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
import { Textarea } from '@dockflow/lib/components/ui/textarea';
import { toast } from '@dockflow/lib/components/ui/toast';
import { suggestFileName } from '@dockflow/lib/smart-defaults/suggest-file-name';
import { useMutation, useQuery } from '@tanstack/react-query';
import {
  ArrowLeft,
  Code2,
  Copy,
  GitFork,
  Lock,
  MessageSquare,
  Plus,
  Star,
  Trash2,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { gistDraftErrors } from '../../functions/github-gist-draft-errors';
import type { GitHubRoute } from '../../functions/github-route';
import { getForgeHost } from '../forge-host/get-forge-host';
import {
  CommentCard,
  CommentComposer,
  githubErrorToast,
  MarkdownBody,
  relativeTime,
  ToggleChips,
  UserChip,
  useInvalidateGitHub,
} from './shared';

export type GistFilter = 'own' | 'starred';

export interface FileDraft {
  key: string;
  filename: string;
  content: string;
  /** Filename as stored on GitHub; null for a file added in this edit. */
  original: string | null;
  removed: boolean;
}

let draftKey = 0;
function newDraft(filename = '', content = '', original: string | null = null): FileDraft {
  draftKey += 1;
  return { key: `draft-${draftKey}`, filename, content, original, removed: false };
}

function FilesEditor({
  files,
  onChange,
  errors = [],
}: {
  files: FileDraft[];
  onChange: (files: FileDraft[]) => void;
  errors?: ReturnType<typeof gistDraftErrors>;
}) {
  const { t } = useTranslation();
  const update = (key: string, patch: Partial<FileDraft>) =>
    onChange(files.map((file) => (file.key === key ? { ...file, ...patch } : file)));
  return (
    <div className="grid gap-2">
      {files.map((file) => (
        <div key={file.key} className="grid gap-1.5 rounded-md border border-border p-2">
          <Label htmlFor={`gist-filename-${file.key}`} className="text-xs">
            {t('repository.gist.filename')}
            <RequiredMark />
          </Label>
          <span className="flex min-w-0 items-center gap-1.5">
            <Input
              id={`gist-filename-${file.key}`}
              aria-required
              value={file.filename}
              disabled={file.original !== null || file.removed}
              onChange={(event) => update(file.key, { filename: event.target.value })}
              placeholder="filename.ext"
              aria-label={t('repository.gist.filename')}
              className="h-7 min-w-0 flex-1 font-mono text-xs"
            />
            {file.removed ? (
              <Badge variant="destructive">{t('repository.gist.willBeDeleted')}</Badge>
            ) : null}
            <Button
              size="sm"
              variant="ghost"
              className="h-7 shrink-0 px-1.5"
              onClick={() =>
                file.original === null
                  ? onChange(files.filter((item) => item.key !== file.key))
                  : update(file.key, { removed: !file.removed })
              }
            >
              {file.removed ? t('repository.gist.undo') : t('repository.gist.remove')}
            </Button>
          </span>
          {errors
            .filter((error) => error.fieldId === `gist-filename-${file.key}`)
            .map((error) => (
              <p key={error.fieldId} role="alert" className="text-xs text-destructive">
                {error.message}
              </p>
            ))}
          {!file.removed ? (
            <>
              <Label htmlFor={`gist-content-${file.key}`} className="text-xs">
                {t('repository.gist.fileContent')}
                <RequiredMark />
              </Label>
              <Textarea
                id={`gist-content-${file.key}`}
                aria-required
                value={file.content}
                onChange={(event) => update(file.key, { content: event.target.value })}
                placeholder={t('repository.gist.fileContent')}
                aria-label={t('repository.gist.contentOf', {
                  filename: file.filename || t('repository.gist.newFile'),
                })}
                rows={6}
                className="min-w-0 font-mono text-xs"
              />
              {errors
                .filter((error) => error.fieldId === `gist-content-${file.key}`)
                .map((error) => (
                  <p key={error.fieldId} role="alert" className="text-xs text-destructive">
                    {error.message}
                  </p>
                ))}
            </>
          ) : null}
        </div>
      ))}
      <Button
        size="sm"
        variant="outline"
        className="h-7 justify-self-start"
        onClick={() =>
          onChange([
            ...files,
            newDraft(
              suggestFileName({
                siblings: files.map((file) => ({ name: file.filename, type: 'file' as const })),
              }),
            ),
          ])
        }
      >
        <Plus className="size-3.5" /> {t('repository.gist.addFile')}
      </Button>
    </div>
  );
}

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
  const trpc = getForgeHost().useForgeApi();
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
  const trpc = getForgeHost().useForgeApi();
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

function changeStatusLabel(changeStatus: unknown): string {
  if (!changeStatus || typeof changeStatus !== 'object') return '';
  const status = changeStatus as Record<string, unknown>;
  const parts = [
    typeof status.additions === 'number' ? `+${status.additions}` : '',
    typeof status.deletions === 'number' ? `−${status.deletions}` : '',
  ].filter(Boolean);
  return parts.join(' ');
}

export function GistDetail({
  id,
  navigate,
}: {
  id: string;
  navigate: (route: GitHubRoute) => void;
}) {
  const { t } = useTranslation();
  const trpc = getForgeHost().useForgeApi();
  const invalidate = useInvalidateGitHub();
  const [editing, setEditing] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [draftDescription, setDraftDescription] = useState('');
  const [draftErrors, setDraftErrors] = useState<ReturnType<typeof gistDraftErrors>>([]);
  const [draftFiles, setDraftFiles] = useState<FileDraft[]>([]);
  const gist = useQuery(trpc.integrations.githubGist.queryOptions({ id }));

  const update = useMutation(
    trpc.integrations.githubUpdateGist.mutationOptions({
      onSuccess: () => {
        toast.add({ title: t('repository.gist.updated') });
        setEditing(false);
        invalidate();
      },
      onError: githubErrorToast(t('repository.gist.couldNotUpdate')),
    }),
  );
  const remove = useMutation(
    trpc.integrations.githubDeleteGist.mutationOptions({
      onSuccess: () => {
        toast.add({ title: t('repository.gist.deleted') });
        invalidate();
        navigate({ kind: 'gists' });
      },
      onError: githubErrorToast(t('repository.gist.couldNotDelete')),
    }),
  );
  const star = useMutation(
    trpc.integrations.githubStarGist.mutationOptions({
      onSuccess: (_data, variables) => {
        toast.add({
          title: variables.starred
            ? t('repository.gist.starredToast')
            : t('repository.gist.unstarredToast'),
        });
        invalidate();
      },
      onError: githubErrorToast(t('repository.gist.couldNotUpdateStar')),
    }),
  );
  const fork = useMutation(
    trpc.integrations.githubForkGist.mutationOptions({
      onSuccess: (data) => {
        toast.add({ title: t('repository.gist.forked') });
        invalidate();
        navigate({ kind: 'gist', id: data.id });
      },
      onError: githubErrorToast(t('repository.gist.couldNotFork')),
    }),
  );
  const comment = useMutation(
    trpc.integrations.githubCommentGist.mutationOptions({
      onSuccess: invalidate,
      onError: githubErrorToast(t('repository.couldNotPostComment')),
    }),
  );

  if (gist.isPending) return <Skeleton className="m-3 h-32 w-auto" />;
  if (gist.isError)
    return (
      <PanelError
        title={t('repository.gist.couldNotLoadGist')}
        error={gist.error}
        onRetry={() => void gist.refetch()}
      />
    );
  const data = gist.data;

  const copy = async (text: string, title: string) => {
    if (await writeClipboardText(text, { source: 'GitHub' })) toast.add({ title });
  };
  const startEditing = () => {
    setDraftDescription(data.description ?? '');
    setDraftFiles(
      data.files.map((file) => newDraft(file.filename, file.content ?? '', file.filename)),
    );
    setEditing(true);
  };
  const saveDraft = () => {
    const nextErrors = gistDraftErrors(draftFiles, {
      filenameLabel: t('repository.gist.filename'),
      contentLabel: t('repository.gist.fileContent'),
      required: t('formFieldRequired'),
      duplicate: t('repository.gist.duplicateFilename'),
    });
    setDraftErrors(nextErrors);
    if (nextErrors[0]) {
      focusFormField(nextErrors[0].fieldId);
      return;
    }
    update.mutate({
      id,
      description: draftDescription.trim(),
      files: draftFiles.map((file) => ({
        filename: file.original ?? file.filename.trim(),
        content: file.removed ? null : file.content,
      })),
    });
  };

  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col">
      <div className="flex min-w-0 flex-wrap items-center gap-2 px-3 pt-3 text-xs">
        <Button
          size="sm"
          variant="ghost"
          className="h-7 px-1.5"
          onClick={() => navigate({ kind: 'gists' })}
        >
          <ArrowLeft className="size-3.5" /> {t('repository.gist.gists')}
        </Button>
        <span className="ms-auto flex flex-wrap items-center gap-1">
          <Button
            size="sm"
            variant="ghost"
            className="h-7 px-1.5"
            disabled={star.isPending}
            onClick={() => star.mutate({ id, starred: !data.starred })}
          >
            <Star className={data.starred ? 'size-3.5 fill-warning text-warning' : 'size-3.5'} />
            {data.starred ? t('repository.gist.unstar') : t('repository.gist.star')}
          </Button>
          <Button
            size="sm"
            variant="ghost"
            className="h-7 px-1.5"
            disabled={fork.isPending}
            onClick={() => fork.mutate({ id })}
          >
            <GitFork className="size-3.5" /> {t('repository.gist.fork')}
          </Button>
          <Button
            size="sm"
            variant="ghost"
            className="h-7 px-1.5"
            disabled={!data.url}
            onClick={() => data.url && void copy(data.url, t('repository.gist.urlCopied'))}
          >
            <Copy className="size-3.5" /> {t('repository.gist.copyUrl')}
          </Button>
          <Button
            size="sm"
            variant="ghost"
            className="h-7 px-1.5"
            onClick={() =>
              data.url &&
              void copy(`<script src="${data.url}.js"></script>`, t('repository.gist.embedCopied'))
            }
          >
            <Code2 className="size-3.5" /> {t('repository.gist.copyEmbed')}
          </Button>
          {!editing ? (
            <Button size="sm" variant="outline" className="h-7" onClick={startEditing}>
              {t('repository.edit')}
            </Button>
          ) : null}
          <Button
            size="sm"
            variant="ghost"
            className="h-7 px-1.5 text-destructive"
            onClick={() => setDeleteOpen(true)}
          >
            <Trash2 className="size-3.5" /> {t('repository.gist.deleteGist')}
          </Button>
        </span>
      </div>
      <ScrollArea className="min-h-0 min-w-0 flex-1">
        <div className="grid gap-3 px-3 py-3">
          <div className="grid gap-1">
            <h2 className="text-base font-semibold break-words">
              {data.description?.trim() || data.files[0]?.filename || t('repository.gist.untitled')}
            </h2>
            <span className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
              <UserChip user={data.owner} />
              <span>
                {t('repository.gist.createdUpdated', {
                  created: relativeTime(data.createdAt),
                  updated: relativeTime(data.updatedAt),
                })}
              </span>
              {data.public ? (
                <Badge variant="outline">{t('repository.gist.publicBadge')}</Badge>
              ) : (
                <Badge variant="outline">
                  <Lock className="size-3" /> {t('repository.gist.secret')}
                </Badge>
              )}
            </span>
          </div>

          {editing ? (
            <div className="grid gap-2 rounded-md border border-border p-3">
              <FormErrorSummary errors={draftErrors} />
              <div className="grid gap-1">
                <Label htmlFor="gist-edit-description" className="text-xs">
                  {t('repository.description')} ({t('formOptional')})
                </Label>
                <Input
                  id="gist-edit-description"
                  value={draftDescription}
                  onChange={(event) => setDraftDescription(event.target.value)}
                  placeholder={t('repository.description')}
                />
              </div>
              <FilesEditor files={draftFiles} onChange={setDraftFiles} errors={draftErrors} />
              <span className="flex justify-end gap-1.5">
                <Button size="sm" variant="outline" onClick={() => setEditing(false)}>
                  {t('repository.cancel')}
                </Button>
                <Button size="sm" disabled={update.isPending} onClick={saveDraft}>
                  {update.isPending ? t('repository.saving') : t('repository.saveChanges')}
                </Button>
              </span>
            </div>
          ) : (
            data.files.map((file) => (
              <div
                key={file.filename}
                className="grid gap-0 overflow-hidden rounded-md border border-border"
              >
                <div className="flex min-w-0 items-center gap-2 border-b border-border bg-muted/40 px-3 py-1.5 text-xs">
                  <span className="min-w-0 truncate font-mono font-medium">{file.filename}</span>
                  {file.language ? <Badge variant="outline">{file.language}</Badge> : null}
                  <span className="ms-auto shrink-0 text-muted-foreground">{file.size} B</span>
                </div>
                <div className="min-w-0 px-3 py-2">
                  {file.truncated ? (
                    <p className="mb-2 text-xs text-muted-foreground">
                      {t('repository.gist.truncated')}
                    </p>
                  ) : null}
                  {file.filename.toLowerCase().endsWith('.md') ? (
                    <MarkdownBody
                      text={file.content ?? ''}
                      empty={t('repository.gist.emptyFile')}
                    />
                  ) : (
                    <pre className="overflow-auto font-mono text-xs leading-prose">
                      {file.content}
                    </pre>
                  )}
                </div>
              </div>
            ))
          )}

          {data.history.length ? (
            <div className="grid gap-1">
              <h3 className="text-sm font-medium">{t('repository.gist.revisions')}</h3>
              {data.history.map((revision, index) => (
                <span
                  key={revision.version ?? index}
                  className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground"
                >
                  <span className="font-mono">{(revision.version ?? '').slice(0, 7)}</span>
                  <span>{relativeTime(revision.committedAt)}</span>
                  <span>{changeStatusLabel(revision.changeStatus)}</span>
                </span>
              ))}
            </div>
          ) : null}

          <div className="grid gap-2">
            <h3 className="text-sm font-medium">{t('repository.comments')}</h3>
            {data.commentsList.length === 0 ? (
              <p className="text-sm text-muted-foreground">{t('repository.noCommentsYet')}</p>
            ) : (
              data.commentsList.map((item) => (
                <CommentCard
                  key={item.id}
                  author={item.author}
                  createdAt={item.createdAt}
                  body={item.body}
                />
              ))
            )}
            <CommentComposer
              pending={comment.isPending}
              onSubmit={(body) => comment.mutate({ id, body })}
            />
          </div>
        </div>
      </ScrollArea>

      <Dialog open={deleteOpen} onOpenChange={setDeleteOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>{t('repository.gist.deleteQuestion')}</DialogTitle>
          </DialogHeader>
          <p className="text-sm text-muted-foreground">{t('repository.gist.deleteDescription')}</p>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDeleteOpen(false)}>
              {t('repository.cancel')}
            </Button>
            <Button
              variant="destructive"
              disabled={remove.isPending}
              onClick={() => remove.mutate({ id })}
            >
              {remove.isPending ? t('repository.deleting') : t('repository.gist.deleteGist')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
