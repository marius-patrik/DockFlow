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
import { writeClipboardText } from '@/lib/clipboard';
import type { GitHubRoute } from '@/lib/github-route';
import { useTRPC } from '@/lib/trpc';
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

type GistFilter = 'own' | 'starred';

interface FileDraft {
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
}: {
  files: FileDraft[];
  onChange: (files: FileDraft[]) => void;
}) {
  const update = (key: string, patch: Partial<FileDraft>) =>
    onChange(files.map((file) => (file.key === key ? { ...file, ...patch } : file)));
  return (
    <div className="grid gap-2">
      {files.map((file) => (
        <div key={file.key} className="grid gap-1.5 rounded-md border border-border p-2">
          <span className="flex min-w-0 items-center gap-1.5">
            <Input
              value={file.filename}
              disabled={file.original !== null || file.removed}
              onChange={(event) => update(file.key, { filename: event.target.value })}
              placeholder="filename.ext"
              aria-label="Filename"
              className="h-7 min-w-0 flex-1 font-mono text-xs"
            />
            {file.removed ? <Badge variant="destructive">will be deleted</Badge> : null}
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
              {file.removed ? 'Undo' : 'Remove'}
            </Button>
          </span>
          {!file.removed ? (
            <Textarea
              value={file.content}
              onChange={(event) => update(file.key, { content: event.target.value })}
              placeholder="File content…"
              aria-label={`Content of ${file.filename || 'new file'}`}
              rows={6}
              className="min-w-0 font-mono text-xs"
            />
          ) : null}
        </div>
      ))}
      <Button
        size="sm"
        variant="outline"
        className="h-7 justify-self-start"
        onClick={() => onChange([...files, newDraft()])}
      >
        <Plus className="size-3.5" /> Add file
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
  const trpc = useTRPC();
  const invalidate = useInvalidateGitHub();
  const [description, setDescription] = useState('');
  const [isPublic, setIsPublic] = useState(true);
  const [files, setFiles] = useState<FileDraft[]>(() => [newDraft()]);
  const create = useMutation(
    trpc.integrations.githubCreateGist.mutationOptions({
      onSuccess: (data) => {
        toast.add({ title: 'Gist created' });
        invalidate();
        onClose();
        navigate(data.id ? { kind: 'gist', id: data.id } : { kind: 'gists' });
      },
      onError: githubErrorToast('Could not create gist'),
    }),
  );
  const valid =
    files.length > 0 &&
    files.every((file) => file.filename.trim() && file.content.trim()) &&
    new Set(files.map((file) => file.filename.trim())).size === files.length;
  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
      <DialogContent className="max-h-[85vh] max-w-2xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>New gist</DialogTitle>
        </DialogHeader>
        <div className="grid gap-2">
          <Input
            value={description}
            onChange={(event) => setDescription(event.target.value)}
            placeholder="Description (optional)"
            aria-label="Description"
          />
          <FilesEditor files={files} onChange={setFiles} />
          <label className="flex items-center gap-1.5 text-xs text-muted-foreground">
            <input
              type="checkbox"
              checked={isPublic}
              onChange={(event) => setIsPublic(event.target.checked)}
            />
            Public gist (anyone with the link can see a secret gist too)
          </label>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button
            disabled={!valid || create.isPending}
            onClick={() =>
              create.mutate({
                description: description.trim(),
                public: isPublic,
                files: files.map((file) => ({
                  filename: file.filename.trim(),
                  content: file.content,
                })),
              })
            }
          >
            {create.isPending
              ? 'Creating…'
              : isPublic
                ? 'Create public gist'
                : 'Create secret gist'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function GistList({ navigate }: { navigate: (route: GitHubRoute) => void }) {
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
        <h2 className="text-base font-semibold">Gists</h2>
        <ToggleChips
          ariaLabel="Gist filter"
          options={[
            ['own', 'Your gists'],
            ['starred', 'Starred'],
          ]}
          value={filter}
          onChange={setFilter}
        />
        <Input
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder="Filter gists…"
          aria-label="Filter gists"
          className="h-7 w-44"
        />
        <Button size="sm" className="ml-auto h-7" onClick={() => setCreateOpen(true)}>
          <Plus className="size-3.5" /> New gist
        </Button>
      </div>
      <ScrollArea className="min-h-0 min-w-0 flex-1">
        <div className="grid gap-0.5 p-2">
          {gists.isPending ? (
            <Skeleton className="h-24 w-full" />
          ) : gists.isError ? (
            <PanelError
              title="Could not load gists"
              error={gists.error}
              onRetry={() => void gists.refetch()}
            />
          ) : items.length === 0 ? (
            <p className="px-2 py-2 text-sm text-muted-foreground">
              {search.trim()
                ? `No gists match “${search.trim()}”.`
                : filter === 'starred'
                  ? 'No starred gists yet. Star a gist and it will show up here.'
                  : 'No gists yet. Create one to share a snippet.'}
            </p>
          ) : (
            items.map((gist) => (
              <button
                key={gist.id}
                type="button"
                className="flex min-w-0 items-start gap-2 rounded-md px-2 py-2 text-left hover:bg-accent"
                onClick={() => navigate({ kind: 'gist', id: gist.id })}
              >
                <Code2 className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
                <span className="min-w-0 flex-1">
                  <span className="flex flex-wrap items-center gap-2">
                    <span className="min-w-0 truncate text-sm font-medium">
                      {gist.description?.trim() || gist.files[0]?.filename || 'Untitled gist'}
                    </span>
                    {!gist.public ? (
                      <Badge variant="outline">
                        <Lock className="size-3" /> secret
                      </Badge>
                    ) : null}
                  </span>
                  <span className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                    <UserChip user={gist.owner} />
                    <span>
                      · updated {relativeTime(gist.updatedAt)} · {gist.files.length}{' '}
                      {gist.files.length === 1 ? 'file' : 'files'}
                    </span>
                    <span className="inline-flex items-center gap-0.5">
                      <MessageSquare className="size-3" /> {gist.comments}
                    </span>
                    <span className="min-w-0 truncate font-mono">
                      {gist.files.map((file) => file.filename).join(', ')}
                    </span>
                  </span>
                </span>
              </button>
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
  const trpc = useTRPC();
  const invalidate = useInvalidateGitHub();
  const [editing, setEditing] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [draftDescription, setDraftDescription] = useState('');
  const [draftFiles, setDraftFiles] = useState<FileDraft[]>([]);
  const gist = useQuery(trpc.integrations.githubGist.queryOptions({ id }));

  const update = useMutation(
    trpc.integrations.githubUpdateGist.mutationOptions({
      onSuccess: () => {
        toast.add({ title: 'Gist updated' });
        setEditing(false);
        invalidate();
      },
      onError: githubErrorToast('Could not update gist'),
    }),
  );
  const remove = useMutation(
    trpc.integrations.githubDeleteGist.mutationOptions({
      onSuccess: () => {
        toast.add({ title: 'Gist deleted' });
        invalidate();
        navigate({ kind: 'gists' });
      },
      onError: githubErrorToast('Could not delete gist'),
    }),
  );
  const star = useMutation(
    trpc.integrations.githubStarGist.mutationOptions({
      onSuccess: (_data, variables) => {
        toast.add({ title: variables.starred ? 'Gist starred' : 'Gist unstarred' });
        invalidate();
      },
      onError: githubErrorToast('Could not update star'),
    }),
  );
  const fork = useMutation(
    trpc.integrations.githubForkGist.mutationOptions({
      onSuccess: (data) => {
        toast.add({ title: 'Gist forked' });
        invalidate();
        navigate({ kind: 'gist', id: data.id });
      },
      onError: githubErrorToast('Could not fork gist'),
    }),
  );
  const comment = useMutation(
    trpc.integrations.githubCommentGist.mutationOptions({
      onSuccess: invalidate,
      onError: githubErrorToast('Could not post comment'),
    }),
  );

  if (gist.isPending) return <Skeleton className="m-3 h-32 w-auto" />;
  if (gist.isError)
    return (
      <PanelError
        title="Could not load gist"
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
  const draftValid =
    draftFiles.some((file) => !file.removed) &&
    draftFiles.every((file) => file.removed || (file.filename.trim() && file.content.trim()));

  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col">
      <div className="flex min-w-0 flex-wrap items-center gap-2 px-3 pt-3 text-xs">
        <Button
          size="sm"
          variant="ghost"
          className="h-7 px-1.5"
          onClick={() => navigate({ kind: 'gists' })}
        >
          <ArrowLeft className="size-3.5" /> Gists
        </Button>
        <span className="ml-auto flex flex-wrap items-center gap-1">
          <Button
            size="sm"
            variant="ghost"
            className="h-7 px-1.5"
            disabled={star.isPending}
            onClick={() => star.mutate({ id, starred: !data.starred })}
          >
            <Star
              className={data.starred ? 'size-3.5 fill-amber-400 text-amber-400' : 'size-3.5'}
            />
            {data.starred ? 'Unstar' : 'Star'}
          </Button>
          <Button
            size="sm"
            variant="ghost"
            className="h-7 px-1.5"
            disabled={fork.isPending}
            onClick={() => fork.mutate({ id })}
          >
            <GitFork className="size-3.5" /> Fork
          </Button>
          <Button
            size="sm"
            variant="ghost"
            className="h-7 px-1.5"
            disabled={!data.url}
            onClick={() => data.url && void copy(data.url, 'Gist URL copied')}
          >
            <Copy className="size-3.5" /> Copy URL
          </Button>
          <Button
            size="sm"
            variant="ghost"
            className="h-7 px-1.5"
            onClick={() =>
              data.url &&
              void copy(`<script src="${data.url}.js"></script>`, 'Embed snippet copied')
            }
          >
            <Code2 className="size-3.5" /> Copy embed
          </Button>
          {!editing ? (
            <Button size="sm" variant="outline" className="h-7" onClick={startEditing}>
              Edit
            </Button>
          ) : null}
          <Button
            size="sm"
            variant="ghost"
            className="h-7 px-1.5 text-destructive"
            onClick={() => setDeleteOpen(true)}
          >
            <Trash2 className="size-3.5" /> Delete
          </Button>
        </span>
      </div>
      <ScrollArea className="min-h-0 min-w-0 flex-1">
        <div className="grid gap-3 px-3 py-3">
          <div className="grid gap-1">
            <h2 className="text-base font-semibold break-words">
              {data.description?.trim() || data.files[0]?.filename || 'Untitled gist'}
            </h2>
            <span className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
              <UserChip user={data.owner} />
              <span>
                created {relativeTime(data.createdAt)} · updated {relativeTime(data.updatedAt)}
              </span>
              {data.public ? (
                <Badge variant="outline">public</Badge>
              ) : (
                <Badge variant="outline">
                  <Lock className="size-3" /> secret
                </Badge>
              )}
            </span>
          </div>

          {editing ? (
            <div className="grid gap-2 rounded-md border border-border p-3">
              <Input
                value={draftDescription}
                onChange={(event) => setDraftDescription(event.target.value)}
                placeholder="Description"
                aria-label="Description"
              />
              <FilesEditor files={draftFiles} onChange={setDraftFiles} />
              <span className="flex justify-end gap-1.5">
                <Button size="sm" variant="outline" onClick={() => setEditing(false)}>
                  Cancel
                </Button>
                <Button
                  size="sm"
                  disabled={!draftValid || update.isPending}
                  onClick={() =>
                    update.mutate({
                      id,
                      description: draftDescription.trim(),
                      files: draftFiles.map((file) => ({
                        filename: file.original ?? file.filename.trim(),
                        content: file.removed ? null : file.content,
                      })),
                    })
                  }
                >
                  {update.isPending ? 'Saving…' : 'Save changes'}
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
                  <span className="ml-auto shrink-0 text-muted-foreground">{file.size} B</span>
                </div>
                <div className="min-w-0 px-3 py-2">
                  {file.truncated ? (
                    <p className="mb-2 text-xs text-muted-foreground">
                      This file is truncated by GitHub.
                    </p>
                  ) : null}
                  {file.filename.toLowerCase().endsWith('.md') ? (
                    <MarkdownBody text={file.content ?? ''} empty="Empty file." />
                  ) : (
                    <pre className="overflow-auto font-mono text-xs leading-relaxed">
                      {file.content}
                    </pre>
                  )}
                </div>
              </div>
            ))
          )}

          {data.history.length ? (
            <div className="grid gap-1">
              <h3 className="text-sm font-medium">Revisions</h3>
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
            <h3 className="text-sm font-medium">Comments</h3>
            {data.commentsList.length === 0 ? (
              <p className="text-sm text-muted-foreground">No comments yet.</p>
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
            <DialogTitle>Delete this gist?</DialogTitle>
          </DialogHeader>
          <p className="text-sm text-muted-foreground">
            The gist and its comments are deleted permanently. This cannot be undone.
          </p>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDeleteOpen(false)}>
              Cancel
            </Button>
            <Button
              variant="destructive"
              disabled={remove.isPending}
              onClick={() => remove.mutate({ id })}
            >
              {remove.isPending ? 'Deleting…' : 'Delete gist'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
