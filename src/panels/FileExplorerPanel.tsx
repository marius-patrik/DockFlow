import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ChevronRight,
  FilePlus2,
  FolderPlus,
  Pencil,
  RefreshCw,
  Search,
  Trash2,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { isUnauthorized, PanelEmpty, PanelError, SignInRequired } from '@/components/PanelStates';
import { Button } from '@/components/ui/button';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuSeparator,
  ContextMenuTrigger,
} from '@/components/ui/context-menu';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Skeleton } from '@/components/ui/skeleton';
import { toast } from '@/components/ui/toast';
import { useSession } from '@/lib/auth-client';
import { FileTypeIcon, FolderTypeIcon } from '@/lib/file-icons';
import { useTRPC } from '@/lib/trpc';
import { cn } from '@/lib/utils';
import { useAppStore } from '@/store/app-store';

interface FileEntry {
  name: string;
  path: string;
  type: 'file' | 'directory';
  size: number;
  modifiedAt: string;
}

type DialogState =
  | { kind: 'create-file' | 'create-folder'; parentPath: string }
  | { kind: 'rename' | 'delete'; entry: FileEntry }
  | null;

function parentOf(path: string): string {
  const index = path.lastIndexOf('/');
  return index === -1 ? '' : path.slice(0, index);
}

function joinPath(parent: string, name: string): string {
  return parent ? `${parent}/${name}` : name;
}

export function FileExplorerPanel() {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const { data: session } = useSession();
  const openFile = useAppStore((state) => state.openFile);
  const selectedFile = useAppStore((state) => state.selectedFile);
  const [dialog, setDialog] = useState<DialogState>(null);
  const [dialogValue, setDialogValue] = useState('');
  const [searchInput, setSearchInput] = useState('');
  const [searchQuery, setSearchQuery] = useState('');

  useEffect(() => {
    const timer = setTimeout(() => setSearchQuery(searchInput.trim()), 300);
    return () => clearTimeout(timer);
  }, [searchInput]);

  // Titlebar File > New file/folder.
  useEffect(() => {
    const onNewFile = () => {
      setDialog({ kind: 'create-file', parentPath: '' });
      setDialogValue('');
    };
    const onNewFolder = () => {
      setDialog({ kind: 'create-folder', parentPath: '' });
      setDialogValue('');
    };
    window.addEventListener('dockflow:new-file', onNewFile);
    window.addEventListener('dockflow:new-folder', onNewFolder);
    return () => {
      window.removeEventListener('dockflow:new-file', onNewFile);
      window.removeEventListener('dockflow:new-folder', onNewFolder);
    };
  }, []);

  const invalidate = async () => {
    await queryClient.invalidateQueries(trpc.files.list.queryFilter());
    await queryClient.invalidateQueries(trpc.git.status.queryFilter());
  };
  const onMutationError = (error: { message: string }) =>
    toast.add({ title: 'File operation failed', description: error.message });

  const create = useMutation(
    trpc.files.create.mutationOptions({
      onSuccess: async (_data, variables) => {
        setDialog(null);
        await invalidate();
        if (variables.type === 'file') openFile(variables.path);
      },
      onError: onMutationError,
    }),
  );
  const rename = useMutation(
    trpc.files.rename.mutationOptions({
      onSuccess: async () => {
        setDialog(null);
        await invalidate();
      },
      onError: onMutationError,
    }),
  );
  const remove = useMutation(
    trpc.files.delete.mutationOptions({
      onSuccess: async () => {
        setDialog(null);
        await invalidate();
      },
      onError: onMutationError,
    }),
  );

  const root = useQuery({
    ...trpc.files.list.queryOptions({}),
    enabled: Boolean(session),
  });
  const search = useQuery({
    ...trpc.files.search.queryOptions({ query: searchQuery }),
    enabled: Boolean(session) && searchQuery.length >= 2,
  });

  if (!session || isUnauthorized(root.error)) return <SignInRequired />;

  const openDialog = (state: NonNullable<DialogState>) => {
    setDialog(state);
    setDialogValue(state.kind === 'rename' ? state.entry.name : '');
  };

  const submitDialog = () => {
    if (!dialog) return;
    const value = dialogValue.trim();
    if (dialog.kind === 'create-file' || dialog.kind === 'create-folder') {
      if (!value) return;
      create.mutate({
        path: joinPath(dialog.parentPath, value),
        type: dialog.kind === 'create-file' ? 'file' : 'directory',
      });
    } else if (dialog.kind === 'rename') {
      if (!value || value === dialog.entry.name) return;
      rename.mutate({
        from: dialog.entry.path,
        to: joinPath(parentOf(dialog.entry.path), value),
      });
    } else if (dialog.kind === 'delete') {
      remove.mutate({ path: dialog.entry.path });
    }
  };

  const nodeMenu = (entry: FileEntry) => (
    <ContextMenuContent>
      {entry.type === 'file' ? (
        <ContextMenuItem onClick={() => openFile(entry.path)}>Open</ContextMenuItem>
      ) : null}
      <ContextMenuItem
        onClick={() =>
          openDialog({
            kind: 'create-file',
            parentPath: entry.type === 'directory' ? entry.path : parentOf(entry.path),
          })
        }
      >
        <FilePlus2 /> New file
      </ContextMenuItem>
      <ContextMenuItem
        onClick={() =>
          openDialog({
            kind: 'create-folder',
            parentPath: entry.type === 'directory' ? entry.path : parentOf(entry.path),
          })
        }
      >
        <FolderPlus /> New folder
      </ContextMenuItem>
      <ContextMenuSeparator />
      <ContextMenuItem onClick={() => openDialog({ kind: 'rename', entry })}>
        <Pencil /> Rename
      </ContextMenuItem>
      <ContextMenuItem variant="destructive" onClick={() => openDialog({ kind: 'delete', entry })}>
        <Trash2 /> Delete
      </ContextMenuItem>
    </ContextMenuContent>
  );

  const renderEntry = (entry: FileEntry, depth: number): React.ReactNode => {
    if (entry.type === 'file') {
      return (
        <ContextMenu key={entry.path}>
          <ContextMenuTrigger
            render={
              <button
                type="button"
                onClick={() => openFile(entry.path)}
                className={cn(
                  'flex w-full items-center gap-1.5 rounded-md px-2 py-1 text-left text-sm hover:bg-accent',
                  selectedFile === entry.path && 'bg-accent text-accent-foreground',
                )}
                style={{ paddingLeft: `${depth * 14 + 22}px` }}
              >
                <FileTypeIcon name={entry.name} />
                <span className="truncate">{entry.name}</span>
              </button>
            }
          />
          {nodeMenu(entry)}
        </ContextMenu>
      );
    }
    return (
      <DirectoryNode
        key={entry.path}
        entry={entry}
        depth={depth}
        renderEntry={renderEntry}
        menu={nodeMenu(entry)}
      />
    );
  };

  return (
    <div className="flex h-full flex-col bg-background">
      <div className="flex items-center gap-1 p-2 pb-1">
        <div className="relative min-w-0 flex-1">
          <Search className="pointer-events-none absolute left-2 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={searchInput}
            onChange={(event) => setSearchInput(event.target.value)}
            placeholder="Search files…"
            className="h-8 pl-7"
          />
        </div>
        <Button
          size="icon"
          variant="ghost"
          aria-label="New file"
          onClick={() => openDialog({ kind: 'create-file', parentPath: '' })}
        >
          <FilePlus2 />
        </Button>
        <Button
          size="icon"
          variant="ghost"
          aria-label="New folder"
          onClick={() => openDialog({ kind: 'create-folder', parentPath: '' })}
        >
          <FolderPlus />
        </Button>
        <Button size="icon" variant="ghost" aria-label="Refresh" onClick={() => void invalidate()}>
          <RefreshCw />
        </Button>
      </div>

      <ScrollArea className="min-h-0 flex-1">
        <div className="p-1.5">
          {searchQuery.length >= 2 ? (
            search.isPending ? (
              <div className="grid gap-2 p-2">
                <Skeleton className="h-4 w-3/4" />
                <Skeleton className="h-4 w-1/2" />
              </div>
            ) : search.isError ? (
              <PanelError title="Search failed" error={search.error} />
            ) : search.data.results.length === 0 ? (
              <p className="p-2 text-sm text-muted-foreground">No matches for “{searchQuery}”.</p>
            ) : (
              search.data.results.map((result) => (
                <button
                  key={`${result.path}-${result.line ?? 'file'}-${result.preview}`}
                  type="button"
                  onClick={() => openFile(result.path)}
                  className="flex w-full flex-col items-start gap-0.5 rounded-md px-2 py-1.5 text-left hover:bg-accent"
                >
                  <span className="flex items-center gap-1.5 text-sm">
                    <FileTypeIcon name={result.path.split('/').pop() ?? result.path} />
                    <span className="truncate">
                      {result.path}
                      {result.line ? `:${result.line}` : ''}
                    </span>
                  </span>
                  {result.preview ? (
                    <span className="w-full truncate pl-6 font-mono text-xs text-muted-foreground">
                      {result.preview}
                    </span>
                  ) : null}
                </button>
              ))
            )
          ) : root.isPending ? (
            <div className="grid gap-2 p-2">
              <Skeleton className="h-4 w-2/3" />
              <Skeleton className="h-4 w-1/2" />
              <Skeleton className="h-4 w-3/4" />
            </div>
          ) : root.isError ? (
            <PanelError title="Could not list files" error={root.error} />
          ) : root.data.entries.length === 0 ? (
            <PanelEmpty
              icon={<FolderPlus />}
              title="Empty project"
              description="Create a file to get started."
            />
          ) : (
            root.data.entries.map((entry) => renderEntry(entry, 0))
          )}
        </div>
      </ScrollArea>

      <Dialog open={dialog !== null} onOpenChange={(open) => !open && setDialog(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {dialog?.kind === 'create-file'
                ? 'New file'
                : dialog?.kind === 'create-folder'
                  ? 'New folder'
                  : dialog?.kind === 'rename'
                    ? 'Rename'
                    : 'Delete'}
            </DialogTitle>
            <DialogDescription>
              {dialog?.kind === 'delete'
                ? `Delete ${dialog.entry.path}${dialog.entry.type === 'directory' ? ' and everything inside it' : ''}? This cannot be undone.`
                : dialog?.kind === 'rename'
                  ? `Rename ${dialog.entry.path}`
                  : `Created in ${dialog && 'parentPath' in dialog ? dialog.parentPath || 'project root' : 'project root'}`}
            </DialogDescription>
          </DialogHeader>
          {dialog && dialog.kind !== 'delete' ? (
            <div className="grid gap-1.5">
              <Label htmlFor="file-dialog-name">Name</Label>
              <Input
                id="file-dialog-name"
                value={dialogValue}
                onChange={(event) => setDialogValue(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter') submitDialog();
                }}
                autoFocus
              />
            </div>
          ) : null}
          <DialogFooter>
            <Button variant="ghost" onClick={() => setDialog(null)}>
              Cancel
            </Button>
            <Button
              variant={dialog?.kind === 'delete' ? 'destructive' : 'default'}
              onClick={submitDialog}
              disabled={
                create.isPending ||
                rename.isPending ||
                remove.isPending ||
                (dialog?.kind !== 'delete' && !dialogValue.trim())
              }
            >
              {dialog?.kind === 'delete'
                ? 'Delete'
                : dialog?.kind === 'rename'
                  ? 'Rename'
                  : 'Create'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function DirectoryNode({
  entry,
  depth,
  renderEntry,
  menu,
}: {
  entry: FileEntry;
  depth: number;
  renderEntry: (entry: FileEntry, depth: number) => React.ReactNode;
  menu: React.ReactNode;
}) {
  const trpc = useTRPC();
  const [open, setOpen] = useState(false);
  const children = useQuery({
    ...trpc.files.list.queryOptions({ path: entry.path }),
    enabled: open,
  });

  return (
    <Collapsible open={open} onOpenChange={setOpen}>
      <ContextMenu>
        <ContextMenuTrigger
          render={
            <CollapsibleTrigger
              render={
                <button
                  type="button"
                  className="flex w-full items-center gap-1.5 rounded-md px-2 py-1 text-left text-sm hover:bg-accent"
                  style={{ paddingLeft: `${depth * 14 + 8}px` }}
                >
                  <ChevronRight
                    className={cn('size-3.5 shrink-0 transition-transform', open && 'rotate-90')}
                  />
                  <FolderTypeIcon open={open} />
                  <span className="truncate">{entry.name}</span>
                </button>
              }
            />
          }
        />
        {menu}
      </ContextMenu>
      <CollapsibleContent>
        {children.isPending ? (
          <Skeleton className="mx-2 my-1 h-4 w-1/2" />
        ) : children.isError ? (
          <p className="px-2 py-1 text-xs text-destructive">{children.error.message}</p>
        ) : children.data.entries.length === 0 ? (
          <p
            className="py-1 text-xs text-muted-foreground"
            style={{ paddingLeft: `${depth * 14 + 36}px` }}
          >
            empty
          </p>
        ) : (
          children.data.entries.map((child) => renderEntry(child, depth + 1))
        )}
      </CollapsibleContent>
    </Collapsible>
  );
}
