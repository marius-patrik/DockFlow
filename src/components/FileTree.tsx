import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ClipboardPaste, Copy, FilePlus2, Scissors, Trash2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { ChevronRight, FolderPlus, Search, SquarePen } from '@/components/AnimatedIcon';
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
import { type DensityVariant, WorkspaceSearchResults } from '@/components/WorkspaceSearch';
import { useSession } from '@/lib/auth-client';
import {
  blobToDataUrl,
  getFileClipboard,
  setFileClipboard,
  useFileClipboard,
  writeClipboardText,
} from '@/lib/clipboard';
import { FileTypeIcon, FolderTypeIcon } from '@/lib/file-icons';
import { confirmDestructiveEnabled } from '@/lib/settings';
import { useTRPC } from '@/lib/trpc';
import { cn } from '@/lib/utils';
import { useActiveFilePath, useAppStore } from '@/store/app-store';

let fileTreeActions: { newFile: () => void; newFolder: () => void; refresh: () => void } | null =
  null;

/** Actions of the mounted full Files tree, for toolbar contributions. */
export function getFileTreeActions() {
  return fileTreeActions;
}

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

/**
 * Unified file tree: ONE component behind the Files tab
 * (density="comfortable", with its search box) and the sidebar Files
 * view (density="compact") — density is the only difference. Context
 * menu + create/rename/delete dialogs live here; toolbar actions are
 * registered by the comfortable (tab) instance.
 */
export function FileTree({
  density = 'comfortable',
  compact: compactProp,
}: {
  density?: DensityVariant;
  /** @deprecated use density="compact" */
  compact?: boolean;
}) {
  const compact = compactProp ?? density === 'compact';
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const { data: session } = useSession();
  const openFile = useAppStore((state) => state.openFile);
  const selectedFile = useActiveFilePath();
  const [dialog, setDialog] = useState<DialogState>(null);
  const [dialogValue, setDialogValue] = useState('');
  const [searchInput, setSearchInput] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const fileClipboard = useFileClipboard();

  useEffect(() => {
    const timer = setTimeout(() => setSearchQuery(searchInput.trim()), 300);
    return () => clearTimeout(timer);
  }, [searchInput]);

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

  const copyFile = useMutation(trpc.files.copy.mutationOptions({ onError: onMutationError }));
  const uploadFile = useMutation(trpc.files.upload.mutationOptions({ onError: onMutationError }));

  /** Paste internal file clipboard into a directory (unique-ified names). */
  const pasteFilesInto = async (targetDir: string) => {
    const clipboard = getFileClipboard();
    if (!clipboard) return;
    for (const source of clipboard.paths) {
      const name = source.split('/').pop() ?? source;
      const dot = name.lastIndexOf('.');
      const stem = dot > 0 ? name.slice(0, dot) : name;
      const ext = dot > 0 ? name.slice(dot) : '';
      let destination = joinPath(targetDir, name);
      if (destination === source) destination = joinPath(targetDir, `${stem} copy${ext}`);
      try {
        if (clipboard.mode === 'cut') {
          await rename.mutateAsync({ from: source, to: destination });
        } else {
          await copyFile.mutateAsync({ from: source, to: destination });
        }
      } catch {
        // Conflict etc. already toasted; try a numbered copy name once.
        try {
          const retry = joinPath(targetDir, `${stem} copy${ext}`);
          if (clipboard.mode === 'cut') {
            await rename.mutateAsync({ from: source, to: retry });
          } else {
            await copyFile.mutateAsync({ from: source, to: retry });
          }
        } catch {
          // Give up on this entry.
        }
      }
    }
    if (clipboard.mode === 'cut') setFileClipboard(null);
    await invalidate();
  };

  /** Paste OS files/images into the project root (or selected folder). */
  const pasteOsFiles = async (files: File[]) => {
    for (const file of files) {
      if (file.size > 10 * 1024 * 1024) {
        toast.add({ title: `${file.name} is too large`, description: 'Paste is capped at 10 MB.' });
        continue;
      }
      const dataUrl = await blobToDataUrl(file).catch(() => null);
      if (!dataUrl) continue;
      const name = file.name || `pasted-${Date.now()}.png`;
      try {
        await uploadFile.mutateAsync({
          path: name,
          dataBase64: dataUrl.split(',')[1] ?? '',
        });
        toast.add({ title: `Pasted ${name}` });
      } catch {
        // Already toasted.
      }
    }
    await invalidate();
  };

  const root = useQuery({
    ...trpc.files.list.queryOptions({}),
    enabled: Boolean(session),
  });

  if (!session || isUnauthorized(root.error)) return compact ? null : <SignInRequired />;

  if (!compact) {
    fileTreeActions = {
      newFile: () => openDialog({ kind: 'create-file', parentPath: '' }),
      newFolder: () => openDialog({ kind: 'create-folder', parentPath: '' }),
      refresh: () => void invalidate(),
    };
  }

  const openDialog = (state: NonNullable<DialogState>) => {
    if (state.kind === 'delete' && !confirmDestructiveEnabled()) {
      remove.mutate({ path: state.entry.path });
      return;
    }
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
      <ContextMenuItem onClick={() => setFileClipboard({ paths: [entry.path], mode: 'copy' })}>
        <Copy /> Copy
      </ContextMenuItem>
      <ContextMenuItem onClick={() => setFileClipboard({ paths: [entry.path], mode: 'cut' })}>
        <Scissors /> Cut
      </ContextMenuItem>
      <ContextMenuItem
        disabled={!fileClipboard}
        onClick={() =>
          void pasteFilesInto(entry.type === 'directory' ? entry.path : parentOf(entry.path))
        }
      >
        <ClipboardPaste /> Paste
      </ContextMenuItem>
      <ContextMenuItem onClick={() => void writeClipboardText(entry.path, { source: 'File path' })}>
        Copy path
      </ContextMenuItem>
      <ContextMenuSeparator />
      <ContextMenuItem onClick={() => openDialog({ kind: 'rename', entry })}>
        <SquarePen /> Rename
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
                data-highlight-active={selectedFile === entry.path || undefined}
                onClick={() => openFile(entry.path)}
                className={cn(
                  'flex w-full min-w-0 items-center gap-1.5 rounded-md px-2 text-left hover:bg-accent',
                  compact ? 'py-0.5 text-[13px]' : 'py-1.5 text-sm',
                  selectedFile === entry.path && 'bg-accent text-accent-foreground',
                )}
                style={{ paddingLeft: `${depth * 14 + 22}px` }}
              >
                <FileTypeIcon name={entry.name} />
                <span className="min-w-0 truncate">{entry.name}</span>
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
        compact={compact}
        renderEntry={renderEntry}
        menu={nodeMenu(entry)}
      />
    );
  };

  return (
    <div
      className={cn('flex h-full min-h-0 w-full min-w-0 flex-col', !compact && 'bg-background')}
      onPaste={(event) => {
        const files = [...event.clipboardData.files];
        if (files.length > 0) {
          event.preventDefault();
          void pasteOsFiles(files);
        } else if (
          getFileClipboard() &&
          !(event.target as HTMLElement).closest('input, textarea')
        ) {
          event.preventDefault();
          void pasteFilesInto('');
        }
      }}
    >
      {!compact ? (
        <div className="flex items-center gap-1 p-2 pb-1">
          <div className="relative min-w-0 flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-2 size-3.5 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={searchInput}
              onChange={(event) => setSearchInput(event.target.value)}
              placeholder="Search files…"
              className="h-8 pl-7"
            />
          </div>
        </div>
      ) : null}

      <ScrollArea className="min-h-0 min-w-0 flex-1">
        <div className="min-w-0 p-1.5">
          {searchQuery.length >= 2 ? (
            <WorkspaceSearchResults query={searchQuery} density={density} />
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
  compact,
  renderEntry,
  menu,
}: {
  entry: FileEntry;
  depth: number;
  compact: boolean;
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
    <Collapsible open={open} onOpenChange={setOpen} className="min-w-0">
      <ContextMenu>
        <ContextMenuTrigger
          render={
            <CollapsibleTrigger
              render={
                <button
                  type="button"
                  className={cn(
                    'flex w-full min-w-0 items-center gap-1.5 rounded-md px-2 text-left hover:bg-accent',
                    compact ? 'py-0.5 text-[13px]' : 'py-1.5 text-sm',
                  )}
                  style={{ paddingLeft: `${depth * 14 + 8}px` }}
                >
                  <ChevronRight
                    className={cn('size-3.5 shrink-0 transition-transform', open && 'rotate-90')}
                  />
                  <FolderTypeIcon open={open} />
                  <span className="min-w-0 truncate">{entry.name}</span>
                </button>
              }
            />
          }
        />
        {menu}
      </ContextMenu>
      <CollapsibleContent className="min-w-0">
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
