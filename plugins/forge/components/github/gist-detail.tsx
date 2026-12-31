import { writeClipboardText } from '@dockflow/lib/clipboard';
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
import { ArrowLeft, Code2, Copy, GitFork, Lock, Star, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { gistDraftErrors } from '../../functions/github-gist-draft-errors';
import type { GitHubRoute } from '../../functions/github-route';
import { CommentCard } from './comment-card';
import { CommentComposer } from './comment-composer';
import type { FileDraft } from './gists';
import { FilesEditor } from './gists-files-editor';
import { newDraft } from './gists-new-draft';
import { githubErrorToast } from './github-error-toast';
import { MarkdownBody } from './markdown-body';
import { relativeTime } from './relative-time';
import { useInvalidateGitHub } from './use-invalidate-git-hub';
import { UserChip } from './user-chip';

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
  const trpc = useTRPC();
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
