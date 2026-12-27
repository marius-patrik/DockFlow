import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { cn } from 'cn';
import { BookOpen, History, Pencil, Plus, Search, Trash2 } from 'lucide-react';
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
import { rewriteWikiLinks } from '@/lib/github-wiki';
import { useTRPC } from '@/lib/trpc';
import { githubErrorToast, MarkdownBody, relativeTime, splitRepo } from './shared';

/**
 * Repository Wiki tab (slice 22). GitHub has no wiki API — the
 * server clones <repo>.wiki.git and commits/pushes edits — so this
 * is a full page list / view / edit / history surface over the
 * githubWiki* procedures. Wiki-internal links are rewritten to
 * /dockflow-wiki/<path> and intercepted here.
 */
export function WikiTab({ fullName }: { fullName: string }) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const { owner, repo } = splitRepo(fullName);
  const [selectedPath, setSelectedPath] = useState<string | null>(null);
  const [revision, setRevision] = useState<string | null>(null);
  const [showHistory, setShowHistory] = useState(false);
  const [search, setSearch] = useState('');
  const [editor, setEditor] = useState<{
    path: string | null;
    title: string;
    content: string;
  } | null>(null);
  const [deleteOpen, setDeleteOpen] = useState(false);

  const wiki = useQuery(trpc.integrations.githubWiki.queryOptions({ owner, repo }));
  const pages = wiki.data?.pages ?? [];
  const regularPages = pages.filter((page) => page.kind === 'page');
  const activePath =
    selectedPath && pages.some((page) => page.path === selectedPath)
      ? selectedPath
      : (regularPages[0]?.path ?? pages[0]?.path ?? null);

  const page = useQuery({
    ...trpc.integrations.githubWikiPage.queryOptions({
      owner,
      repo,
      path: activePath ?? 'Home.md',
      ...(revision ? { sha: revision } : {}),
    }),
    enabled: Boolean(activePath),
  });
  const history = useQuery({
    ...trpc.integrations.githubWikiHistory.queryOptions({
      owner,
      repo,
      path: activePath ?? 'Home.md',
    }),
    enabled: Boolean(activePath && showHistory),
  });
  const searchResults = useQuery({
    ...trpc.integrations.githubWikiSearch.queryOptions({ owner, repo, query: search.trim() }),
    enabled: search.trim().length >= 2,
  });

  const invalidate = () =>
    queryClient.invalidateQueries({
      predicate: (query) =>
        Array.isArray(query.queryKey) && JSON.stringify(query.queryKey).includes('githubWiki'),
    });

  const save = useMutation(
    trpc.integrations.githubWikiSavePage.mutationOptions({
      onSuccess: async (data) => {
        toast.add({
          title: data.created ? `Wiki page “${data.title}” created` : 'Wiki page saved',
        });
        setEditor(null);
        setRevision(null);
        setSelectedPath(data.path);
        await invalidate();
      },
      onError: githubErrorToast('Could not save wiki page'),
    }),
  );
  const remove = useMutation(
    trpc.integrations.githubWikiDeletePage.mutationOptions({
      onSuccess: async () => {
        toast.add({ title: 'Wiki page deleted' });
        setDeleteOpen(false);
        setSelectedPath(null);
        setRevision(null);
        await invalidate();
      },
      onError: githubErrorToast('Could not delete wiki page'),
    }),
  );

  const rendered = useMemo(
    () => (page.data ? rewriteWikiLinks(page.data.content, pages) : ''),
    [page.data, pages],
  );
  const renderedSidebar = useMemo(
    () => (wiki.data?.sidebar ? rewriteWikiLinks(wiki.data.sidebar, pages) : null),
    [wiki.data?.sidebar, pages],
  );

  if (wiki.isPending) return <Skeleton className="m-3 h-24 w-auto" />;
  if (wiki.isError)
    return (
      <PanelError
        title="Could not load wiki"
        error={wiki.error}
        onRetry={() => void wiki.refetch()}
      />
    );
  const data = wiki.data;

  const openPage = (path: string) => {
    setSelectedPath(path);
    setRevision(null);
    setShowHistory(false);
  };

  const interceptWikiLinks = (event: React.MouseEvent) => {
    const anchor = (event.target as HTMLElement).closest('a');
    const href = anchor?.getAttribute('href');
    if (!href?.startsWith('/dockflow-wiki/')) return;
    event.preventDefault();
    event.stopPropagation();
    openPage(decodeURIComponent(href.slice('/dockflow-wiki/'.length)));
  };

  const newPageButton = data.canPush ? (
    <Button size="sm" onClick={() => setEditor({ path: null, title: '', content: '' })}>
      <Plus className="size-4" /> New page
    </Button>
  ) : null;

  const editorDialog = (
    <Dialog open={editor !== null} onOpenChange={(open) => !open && setEditor(null)}>
      <DialogContent className="max-w-3xl">
        <DialogHeader>
          <DialogTitle>{editor?.path ? 'Edit wiki page' : 'New wiki page'}</DialogTitle>
        </DialogHeader>
        {editor ? (
          <div className="grid gap-2">
            <Input
              aria-label="Page title"
              placeholder="Page title"
              value={editor.title}
              onChange={(event) => setEditor({ ...editor, title: event.target.value })}
            />
            <Textarea
              aria-label="Page content"
              placeholder="Markdown content…"
              rows={18}
              className="font-mono text-sm"
              value={editor.content}
              onChange={(event) => setEditor({ ...editor, content: event.target.value })}
            />
            <p className="text-xs text-muted-foreground">
              Saved as a commit to {fullName}.wiki.git
              {editor.path ? ' — changing the title renames the page.' : '.'}
            </p>
          </div>
        ) : null}
        <DialogFooter>
          <Button variant="ghost" onClick={() => setEditor(null)}>
            Cancel
          </Button>
          <Button
            disabled={!editor?.title.trim() || save.isPending}
            onClick={() =>
              editor &&
              save.mutate({
                owner,
                repo,
                ...(editor.path ? { path: editor.path } : {}),
                title: editor.title.trim(),
                content: editor.content,
              })
            }
          >
            {save.isPending ? 'Saving…' : 'Save page'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );

  if (!data.enabled) {
    return (
      <div className="grid gap-2 p-4">
        <p className="text-sm font-medium">Wiki is disabled for this repository.</p>
        <p className="text-sm text-muted-foreground">
          Enable it in Settings → Features → Wiki, then create the first page here.
        </p>
      </div>
    );
  }

  if (!data.initialized) {
    return (
      <div className="grid gap-3 p-4">
        <div>
          <p className="text-sm font-medium">This wiki has no pages yet.</p>
          <p className="text-sm text-muted-foreground">
            {data.canPush
              ? 'Create the first page — it is committed and pushed to the wiki repository.'
              : 'You do not have write access to create the first page.'}
          </p>
        </div>
        <div>{newPageButton}</div>
        {editorDialog}
      </div>
    );
  }

  return (
    <div className="flex min-h-0 flex-1" onClickCapture={interceptWikiLinks}>
      <aside className="flex w-60 shrink-0 flex-col gap-2 border-r border-border p-2">
        <div className="relative">
          <Search className="pointer-events-none absolute top-2 left-2 size-4 text-muted-foreground" />
          <Input
            aria-label="Search wiki"
            placeholder="Search wiki…"
            className="pl-8"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
        </div>
        {search.trim().length >= 2 ? (
          <ScrollArea className="min-h-0 flex-1">
            <div className="grid gap-1">
              {searchResults.isPending ? (
                <Skeleton className="h-10 w-full" />
              ) : (searchResults.data?.hits.length ?? 0) === 0 ? (
                <p className="px-2 py-1 text-xs text-muted-foreground">No matches.</p>
              ) : (
                searchResults.data?.hits.map((hit) => (
                  <button
                    key={hit.path}
                    type="button"
                    className="rounded-md px-2 py-1.5 text-left hover:bg-accent"
                    onClick={() => openPage(hit.path)}
                  >
                    <span className="block truncate text-sm font-medium">{hit.title}</span>
                    {hit.excerpt ? (
                      <span className="block truncate text-xs text-muted-foreground">
                        {hit.line ? `Line ${hit.line}: ` : ''}
                        {hit.excerpt}
                      </span>
                    ) : null}
                  </button>
                ))
              )}
            </div>
          </ScrollArea>
        ) : (
          <ScrollArea className="min-h-0 flex-1">
            <nav aria-label="Wiki pages" className="grid gap-0.5">
              {pages.map((entry) => (
                <button
                  key={entry.path}
                  type="button"
                  className={cn(
                    'flex items-center gap-1.5 rounded-md px-2 py-1.5 text-left text-sm hover:bg-accent',
                    entry.path === activePath && 'bg-accent font-medium',
                  )}
                  onClick={() => openPage(entry.path)}
                >
                  <BookOpen className="size-3.5 shrink-0 text-muted-foreground" />
                  <span className="min-w-0 flex-1 truncate">{entry.title}</span>
                  {entry.kind !== 'page' ? <Badge variant="secondary">{entry.kind}</Badge> : null}
                </button>
              ))}
            </nav>
            {renderedSidebar ? (
              <div className="mt-3 border-t border-border pt-2">
                <MarkdownBody text={renderedSidebar} />
              </div>
            ) : null}
          </ScrollArea>
        )}
        {newPageButton}
        <p className="truncate px-1 font-mono text-[11px] text-muted-foreground">{data.cloneUrl}</p>
      </aside>

      <section className="flex min-w-0 flex-1 flex-col">
        <div className="flex flex-wrap items-center gap-2 border-b border-border px-3 py-2">
          <h2 className="min-w-0 flex-1 truncate text-base font-semibold">
            {page.data?.title ?? 'Wiki'}
          </h2>
          {revision ? (
            <>
              <Badge variant="secondary">Revision {revision.slice(0, 7)}</Badge>
              <Button size="sm" variant="ghost" onClick={() => setRevision(null)}>
                Back to current
              </Button>
            </>
          ) : null}
          <Button
            size="sm"
            variant={showHistory ? 'secondary' : 'ghost'}
            onClick={() => setShowHistory((value) => !value)}
          >
            <History className="size-4" /> History
          </Button>
          {data.canPush && page.data && !revision ? (
            <>
              <Button
                size="sm"
                variant="ghost"
                onClick={() =>
                  setEditor({
                    path: page.data.path,
                    title: page.data.title,
                    content: page.data.content,
                  })
                }
              >
                <Pencil className="size-4" /> Edit
              </Button>
              <Button size="sm" variant="ghost" onClick={() => setDeleteOpen(true)}>
                <Trash2 className="size-4" /> Delete
              </Button>
            </>
          ) : null}
        </div>

        {showHistory ? (
          <ScrollArea className="max-h-64 border-b border-border">
            <div className="grid gap-0.5 p-2">
              {history.isPending ? (
                <Skeleton className="h-10 w-full" />
              ) : (history.data?.entries.length ?? 0) === 0 ? (
                <p className="px-2 py-1 text-xs text-muted-foreground">No history.</p>
              ) : (
                history.data?.entries.map((entry) => (
                  <button
                    key={entry.sha}
                    type="button"
                    className={cn(
                      'flex items-baseline gap-2 rounded-md px-2 py-1.5 text-left text-sm hover:bg-accent',
                      entry.sha === revision && 'bg-accent',
                    )}
                    onClick={() => setRevision(entry.sha)}
                  >
                    <span className="font-mono text-xs text-muted-foreground">
                      {entry.sha.slice(0, 7)}
                    </span>
                    <span className="min-w-0 flex-1 truncate">{entry.message}</span>
                    <span className="shrink-0 text-xs text-muted-foreground">
                      {entry.author} · {relativeTime(entry.date)}
                    </span>
                  </button>
                ))
              )}
            </div>
          </ScrollArea>
        ) : null}

        <ScrollArea className="min-h-0 flex-1">
          <article className="mx-auto w-full max-w-3xl p-4">
            {page.isPending ? (
              <Skeleton className="h-24 w-full" />
            ) : page.isError ? (
              <PanelError
                title="Could not load page"
                error={page.error}
                onRetry={() => void page.refetch()}
              />
            ) : (
              <MarkdownBody text={rendered} empty="This page is empty." />
            )}
            {data.footer ? (
              <footer className="mt-6 border-t border-border pt-3 text-muted-foreground">
                <MarkdownBody text={rewriteWikiLinks(data.footer, pages)} />
              </footer>
            ) : null}
          </article>
        </ScrollArea>
      </section>

      {editorDialog}
      <Dialog open={deleteOpen} onOpenChange={setDeleteOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Delete wiki page?</DialogTitle>
          </DialogHeader>
          <p className="text-sm text-muted-foreground">
            “{page.data?.title}” will be removed in a new commit to the wiki repository. It stays
            recoverable from history.
          </p>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setDeleteOpen(false)}>
              Cancel
            </Button>
            <Button
              variant="destructive"
              disabled={!activePath || remove.isPending}
              onClick={() => activePath && remove.mutate({ owner, repo, path: activePath })}
            >
              {remove.isPending ? 'Deleting…' : 'Delete page'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
