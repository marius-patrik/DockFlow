import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { cn } from 'cn';
import { ClipboardPaste, Copy, FilePlus2, Music2, Scissors, Trash2 } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ChevronRight, FolderPlus, Search, SquarePen } from '@/components/AnimatedIcon';
import { isUnauthorized, PanelEmpty, PanelError, SignInRequired } from '@/components/PanelStates';
import { Button } from '@/components/ui/button';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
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
import { ctxAttrs, useContextActions } from '@/lib/context-target';
import { FileTypeIcon, FolderTypeIcon } from '@/lib/file-icons';
import { openPanel } from '@/lib/layout';
import { isMusicAudioPath, requestMusicPlayback } from '@/lib/music-shell';
import { confirmDestructiveEnabled, useSetting } from '@/lib/settings';
import { suggestFileName, suggestFolderName } from '@/lib/smart-defaults/suggest-file-name';
import type { ToolbarAction } from '@/lib/toolbar';
import { useToolbarFocus } from '@/lib/toolbar-focus';
import { useTRPC } from '@/lib/trpc';
import { compactFolderChild } from '@/lib/workbench-options/compact-folder-chain';
import { incrementalName } from '@/lib/workbench-options/incremental-name';
import { keyboardNavMatch } from '@/lib/workbench-options/keyboard-nav-match';
import { isExcludedPath, parseFilesExclude } from '@/lib/workbench-options/match-files-exclude';
import { type NestedEntry, nestFileEntries } from '@/lib/workbench-options/nest-file-entries';
import {
  type FileNestingPattern,
  parseFileNestingPatterns,
} from '@/lib/workbench-options/parse-file-nesting-patterns';
import { resolveIncrementalNaming } from '@/lib/workbench-options/resolve-incremental-naming';
import { resolveListKeyboardNavigation } from '@/lib/workbench-options/resolve-list-keyboard-navigation';
import {
  resolveTreeExpandMode,
  type TreeExpandMode,
} from '@/lib/workbench-options/resolve-tree-expand-mode';
import { resolveWorkbenchOptions } from '@/lib/workbench-options/resolve-workbench-options';
import {
  resolveExplorerSortOrder,
  sortExplorerEntries,
} from '@/lib/workbench-options/sort-explorer-entries';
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
  symlink?: boolean;
  size: number;
  modifiedAt: string;
}

type DialogState =
  | { kind: 'create-file' | 'create-folder'; parentPath: string }
  | { kind: 'rename' | 'delete'; entry: FileEntry }
  | { kind: 'move'; from: string; to: string }
  | null;

/** Drag-and-drop move wiring shared by every tree row. */
interface TreeDragAndDrop {
  dropTargetPath: string | null;
  onDragStartEntry: (event: React.DragEvent, entry: FileEntry) => void;
  onDragOverFolder: (event: React.DragEvent, path: string) => void;
  onDragLeaveFolder: (path: string) => void;
  onDropOnFolder: (event: React.DragEvent, path: string) => void;
}

function parentOf(path: string): string {
  const index = path.lastIndexOf('/');
  return index === -1 ? '' : path.slice(0, index);
}

function joinPath(parent: string, name: string): string {
  return parent ? `${parent}/${name}` : name;
}

/** Indent-guide background for a tree row; colour/width/offset are
 * --tree-guide-* theme vars, visibility is the workbench setting. */
function treeGuideStyle(
  depth: number,
  treeIndent: number,
  guides: 'none' | 'always' | 'onHover',
): React.CSSProperties {
  if (guides === 'none' || depth === 0) return {};
  return {
    backgroundImage: `repeating-linear-gradient(to right, transparent 0, transparent calc(${treeIndent}px - var(--tree-guide-width)), var(--tree-guide-color) calc(${treeIndent}px - var(--tree-guide-width)), var(--tree-guide-color) ${treeIndent}px)`,
    backgroundSize: `${depth * treeIndent}px 100%`,
    backgroundRepeat: 'no-repeat',
    backgroundPosition: 'var(--tree-guide-offset) 0',
  };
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
  density?: DensityVariant | undefined;
  /** @deprecated use density="compact" */
  compact?: boolean | undefined;
}) {
  const compact = compactProp ?? density === 'compact';
  const { t } = useTranslation();
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const { data: session } = useSession();
  const openFile = useAppStore((state) => state.openFile);
  const selectedFile = useActiveFilePath();
  // One-shot tab-menu reveal: expands/scrolls even with autoReveal
  // off, and wins over autoReveal until another editor activates.
  const explorerRevealRequest = useAppStore((state) => state.explorerRevealRequest);
  const revealPath = explorerRevealRequest?.path ?? null;
  const revealNonce = explorerRevealRequest?.nonce;
  const treeRef = useRef<HTMLDivElement>(null);
  const [dialog, setDialog] = useState<DialogState>(null);
  const [dialogValue, setDialogValue] = useState('');
  const dialogToken = useRef(0);
  const [searchInput, setSearchInput] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [focusedEntry, setFocusedEntry] = useState<FileEntry | null>(null);
  const fileClipboard = useFileClipboard();
  const sortOrder = resolveExplorerSortOrder(useSetting('explorer.sortOrder'));
  const confirmDelete = useSetting<boolean>('explorer.confirmDelete') !== false;
  const autoReveal = useSetting<boolean>('explorer.autoReveal') !== false;
  const autoRevealPath = revealPath ?? (autoReveal ? selectedFile : null);
  const gitDecorationsEnabled = useSetting<boolean>('git.decorationsEnabled') !== false;
  const badgesSetting = useSetting<boolean>('explorer.decorationsBadges') !== false;
  const colorsSetting = useSetting<boolean>('explorer.decorationsColors') !== false;
  const decorationsBadges = gitDecorationsEnabled && badgesSetting;
  const decorationsColors = gitDecorationsEnabled && colorsSetting;
  const excludePatterns = parseFilesExclude(useSetting('files.exclude'));
  const compactFolders = useSetting<boolean>('explorer.compactFolders') === true;
  const confirmDragAndDrop = useSetting<boolean>('explorer.confirmDragAndDrop') !== false;
  const treeExpandMode = resolveTreeExpandMode(useSetting('workbench.treeExpandMode'));
  const listHorizontalScrolling = useSetting<boolean>('workbench.listHorizontalScrolling') === true;
  const incrementalNaming = resolveIncrementalNaming(useSetting('explorer.incrementalNaming'));
  const listKeyboardNavigation = resolveListKeyboardNavigation(
    useSetting('workbench.listKeyboardNavigation'),
  );
  const navBuffer = useRef<{ text: string; timer: ReturnType<typeof setTimeout> | null }>({
    text: '',
    timer: null,
  });
  const fileNestingEnabled = useSetting<boolean>('explorer.fileNesting.enabled') === true;
  const nestingPatternSetting = useSetting('explorer.fileNesting.patterns');
  const nestingPatterns = fileNestingEnabled
    ? parseFileNestingPatterns(nestingPatternSetting)
    : null;
  const [dragPath, setDragPath] = useState<string | null>(null);
  const [dropTargetPath, setDropTargetPath] = useState<string | null>(null);
  const workbench = resolveWorkbenchOptions({
    'workbench.treeIndent': useSetting('workbench.treeIndent'),
    'workbench.treeRenderIndentGuides': useSetting('workbench.treeRenderIndentGuides'),
  });
  const gitStatus = useQuery({
    ...trpc.git.status.queryOptions(),
    enabled: Boolean(session) && (decorationsBadges || decorationsColors),
  });
  const gitDecorations = new Map<string, string>();
  if (gitStatus.data) {
    for (const entry of gitStatus.data.unstaged) gitDecorations.set(entry.path, entry.status);
    for (const entry of gitStatus.data.staged) gitDecorations.set(entry.path, entry.status);
    for (const path of gitStatus.data.untracked) gitDecorations.set(path, 'U');
  }
  const decorationFor = (path: string): string | undefined => {
    const direct = gitDecorations.get(path);
    if (direct) return direct;
    for (const changed of gitDecorations.keys()) {
      if (changed.startsWith(`${path}/`)) return 'M';
    }
    return undefined;
  };

  const visibleEntries = (entries: FileEntry[]): FileEntry[] =>
    excludePatterns.length === 0
      ? entries
      : entries.filter((entry) => !isExcludedPath(entry.path, excludePatterns));

  useEffect(() => {
    const timer = setTimeout(() => setSearchQuery(searchInput.trim()), 300);
    return () => clearTimeout(timer);
  }, [searchInput]);

  useEffect(() => {
    const targetPath = revealPath ?? (autoReveal ? selectedFile : null);
    if (!targetPath) return;
    // Ancestor folders load async, so a one-shot reveal retries until
    // the row exists; plain autoReveal keeps its single delayed scroll.
    // Scoped to this tree instance (sidebar + Files tab both mount one).
    let timer: ReturnType<typeof setTimeout> | undefined;
    let attempts = 0;
    const scrollToRow = () => {
      const row = treeRef.current?.querySelector(
        `[data-explorer-path="${CSS.escape(targetPath)}"]`,
      );
      if (row) {
        row.scrollIntoView({ block: 'nearest' });
        return;
      }
      attempts += 1;
      if (revealNonce !== undefined && attempts < 20) timer = setTimeout(scrollToRow, 100);
    };
    timer = setTimeout(scrollToRow, 150);
    return () => clearTimeout(timer);
    // revealNonce re-runs the scroll when the same file is revealed again.
  }, [autoReveal, selectedFile, revealPath, revealNonce]);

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
  // Slice 22: Explorer open-with / send-to Music. importFromHost is
  // host-access gated server-side; playback requests queue until the
  // Music panel mounts.
  const importMusic = useMutation(trpc.music.importFromHost.mutationOptions());
  const sendToMusic = async (entry: FileEntry, play: boolean) => {
    try {
      const result = await importMusic.mutateAsync({ path: entry.path });
      await queryClient.invalidateQueries({ queryKey: trpc.music.library.queryKey() });
      toast.add({ type: 'success', title: t('music.shellAddedToLibrary') });
      if (play) {
        openPanel('music');
        requestMusicPlayback({ trackIds: result.trackIds, label: entry.name });
      }
    } catch (error) {
      toast.add({
        type: 'error',
        title: t('music.shellImportFailed'),
        description: error instanceof Error ? error.message : undefined,
      });
    }
  };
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

  if (!compact) {
    fileTreeActions = {
      newFile: () => openDialog({ kind: 'create-file', parentPath: '' }),
      newFolder: () => openDialog({ kind: 'create-folder', parentPath: '' }),
      refresh: () => void invalidate(),
    };
  }

  /** explorer.confirmDragAndDrop: ask first when the setting is on. */
  const moveEntryTo = (from: string, targetDir: string) => {
    const name = from.split('/').pop() ?? from;
    const to = joinPath(targetDir, name);
    if (to === from) return;
    if (targetDir === from || targetDir.startsWith(`${from}/`)) {
      toast.add({ title: 'Cannot move a folder into itself' });
      return;
    }
    if (confirmDragAndDrop) {
      setDialog({ kind: 'move', from, to });
    } else {
      rename.mutate({ from, to });
    }
  };

  const treeDragAndDrop: TreeDragAndDrop = {
    dropTargetPath,
    onDragStartEntry: (event, entry) => {
      setDragPath(entry.path);
      event.dataTransfer.setData('application/x-dockflow-file', entry.path);
      event.dataTransfer.effectAllowed = 'move';
    },
    onDragOverFolder: (event, path) => {
      if (!dragPath || dragPath === path) return;
      event.preventDefault();
      event.stopPropagation();
      event.dataTransfer.dropEffect = 'move';
      setDropTargetPath(path);
    },
    onDragLeaveFolder: (path) => {
      setDropTargetPath((current) => (current === path ? null : current));
    },
    onDropOnFolder: (event, path) => {
      event.preventDefault();
      event.stopPropagation();
      const from = event.dataTransfer.getData('application/x-dockflow-file') || dragPath;
      setDragPath(null);
      setDropTargetPath(null);
      if (from) moveEntryTo(from, path);
    },
  };

  const openDialog = (state: NonNullable<DialogState>) => {
    if (state.kind === 'delete' && (!confirmDelete || !confirmDestructiveEnabled())) {
      remove.mutate({ path: state.entry.path });
      return;
    }
    setDialog(state);
    dialogToken.current += 1;
    if (state.kind !== 'create-file' && state.kind !== 'create-folder') {
      setDialogValue(state.kind === 'rename' ? state.entry.name : '');
      return;
    }
    // explorer.incrementalNaming: smart = sibling/active inference
    // (UX phase 33), simple = untitled/new-folder uniquified, disabled
    // = empty. Generic prefill immediately, then refine from the
    // target folder's siblings once listed — a late fetch only
    // replaces the generic text, never user typing.
    if (incrementalNaming === 'disabled') {
      setDialogValue('');
      return;
    }
    const activeFileName = selectedFile?.split('/').pop();
    const kind = state.kind === 'create-file' ? 'file' : 'folder';
    const generic =
      incrementalNaming === 'simple'
        ? incrementalName(kind)
        : kind === 'file'
          ? suggestFileName({ activeFileName })
          : suggestFolderName();
    setDialogValue(generic);
    const token = dialogToken.current;
    void queryClient
      .fetchQuery(trpc.files.list.queryOptions(state.parentPath ? { path: state.parentPath } : {}))
      .then((data) => {
        if (dialogToken.current !== token) return;
        const suggestion =
          incrementalNaming === 'simple'
            ? incrementalName(kind, data.entries)
            : kind === 'file'
              ? suggestFileName({ siblings: data.entries, activeFileName })
              : suggestFolderName(data.entries);
        setDialogValue((current) => (current === generic ? suggestion : current));
      })
      .catch(() => undefined);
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
    } else if (dialog.kind === 'move') {
      setDialog(null);
      rename.mutate({ from: dialog.from, to: dialog.to });
    }
  };

  // Target-aware context actions: right-clicking a file/folder shows
  // that entry's actions (registered here, resolved by payload path).
  const entryActions = (entry: FileEntry): ToolbarAction[] => {
    const parentPath = entry.type === 'directory' ? entry.path : parentOf(entry.path);
    return [
      ...(entry.type === 'file'
        ? [{ id: 'file.open', label: 'Open', onSelect: () => openFile(entry.path) }]
        : []),
      ...(entry.type === 'directory' || isMusicAudioPath(entry.path)
        ? [
            {
              id: 'file.open-in-music',
              label: t('music.shellOpenInMusic'),
              icon: Music2,
              disabled: importMusic.isPending,
              onSelect: () => void sendToMusic(entry, true),
            },
            {
              id: 'file.add-to-music-library',
              label: t('music.shellAddToMusicLibrary'),
              icon: Music2,
              disabled: importMusic.isPending,
              onSelect: () => void sendToMusic(entry, false),
            },
          ]
        : []),
      {
        id: 'file.new-file',
        label: 'New file',
        icon: FilePlus2,
        onSelect: () => openDialog({ kind: 'create-file', parentPath }),
      },
      {
        id: 'file.new-folder',
        label: 'New folder',
        icon: FolderPlus,
        onSelect: () => openDialog({ kind: 'create-folder', parentPath }),
      },
      {
        id: 'file.copy',
        label: 'Copy',
        icon: Copy,
        separatorBefore: true,
        onSelect: () => setFileClipboard({ paths: [entry.path], mode: 'copy' }),
      },
      {
        id: 'file.cut',
        label: 'Cut',
        icon: Scissors,
        onSelect: () => setFileClipboard({ paths: [entry.path], mode: 'cut' }),
      },
      {
        id: 'file.paste',
        label: 'Paste',
        icon: ClipboardPaste,
        disabled: !fileClipboard,
        onSelect: () => void pasteFilesInto(parentPath),
      },
      {
        id: 'file.copy-path',
        label: 'Copy path',
        onSelect: () => void writeClipboardText(entry.path, { source: 'File path' }),
      },
      {
        id: 'file.rename',
        label: 'Rename',
        icon: SquarePen,
        separatorBefore: true,
        onSelect: () => openDialog({ kind: 'rename', entry }),
      },
      {
        id: 'file.delete',
        label: 'Delete',
        icon: Trash2,
        destructive: true,
        onSelect: () => openDialog({ kind: 'delete', entry }),
      },
    ];
  };

  useContextActions(['file', 'folder'], (target) => {
    const path = target.payload.path;
    if (!path) return null;
    return entryActions({
      name: target.payload.name ?? path.split('/').pop() ?? path,
      path,
      type: target.type === 'folder' ? 'directory' : 'file',
      size: 0,
      modifiedAt: '',
    });
  });

  // Focused entry = global-toolbar target while the Files tab is active
  // (the compact sidebar tree shares the same focus registration).
  useToolbarFocus(
    focusedEntry
      ? {
          panelId: 'files',
          key: `file:${focusedEntry.path}`,
          type: focusedEntry.type === 'directory' ? 'folder' : 'file',
          label: focusedEntry.name,
          actions: entryActions(focusedEntry),
        }
      : null,
  );

  if (!session || isUnauthorized(root.error)) {
    return compact ? (
      <p className="px-2 py-1 text-xs text-muted-foreground">Sign in to browse files.</p>
    ) : (
      <SignInRequired />
    );
  }

  const renderEntry = (
    entry: FileEntry,
    depth: number,
    nested: NestedEntry<FileEntry>[] = [],
  ): React.ReactNode => {
    if (entry.type === 'file') {
      const row = (nestedOpen: boolean, toggleNested?: () => void) => (
        <button
          key={entry.path}
          type="button"
          data-explorer-path={entry.path}
          data-explorer-name={entry.name}
          {...ctxAttrs('file', { path: entry.path, name: entry.name, label: entry.name })}
          data-tree-row
          data-highlight-active={
            selectedFile === entry.path || revealPath === entry.path || undefined
          }
          draggable
          onDragStart={(event) => treeDragAndDrop.onDragStartEntry(event, entry)}
          onDragEnd={() => {
            setDragPath(null);
            setDropTargetPath(null);
          }}
          aria-expanded={nested.length > 0 ? nestedOpen : undefined}
          onClick={() => {
            setFocusedEntry(entry);
            openFile(entry.path);
            toggleNested?.();
          }}
          onDoubleClick={() => openFile(entry.path, { permanent: true })}
          data-compact={compact || undefined}
          className={cn(
            'flex w-full min-w-0 items-center text-left hover:bg-accent',
            (selectedFile === entry.path || revealPath === entry.path) &&
              'bg-accent text-accent-foreground',
          )}
          style={{
            paddingLeft: `${depth * workbench.treeIndent + (nested.length > 0 ? 8 : 22)}px`,
            ...treeGuideStyle(depth, workbench.treeIndent, workbench.treeRenderIndentGuides),
          }}
        >
          {nested.length > 0 ? (
            <ChevronRight
              className={cn('size-3.5 shrink-0 transition-transform', nestedOpen && 'rotate-90')}
            />
          ) : null}
          <FileTypeIcon name={entry.name} />
          <span
            className={cn(
              listHorizontalScrolling ? 'whitespace-nowrap' : 'min-w-0 truncate',
              decorationsColors &&
                decorationFor(entry.path) &&
                (decorationFor(entry.path) === 'U'
                  ? 'text-success'
                  : decorationFor(entry.path) === 'D'
                    ? 'text-destructive line-through'
                    : 'text-warning'),
            )}
          >
            {entry.name}
          </span>
          {entry.symlink ? (
            <span
              className="ml-auto shrink-0 text-[10px] text-muted-foreground"
              aria-label="Symbolic link"
            >
              ↗
            </span>
          ) : null}
          {decorationsBadges && decorationFor(entry.path) ? (
            <span className="ml-auto shrink-0 font-mono text-[10px] text-muted-foreground">
              {decorationFor(entry.path)}
            </span>
          ) : null}
        </button>
      );
      if (nested.length === 0) return row(false);
      return (
        <NestedFileNode
          key={entry.path}
          nested={nested}
          depth={depth}
          renderEntry={renderEntry}
          autoRevealPath={autoRevealPath}
        >
          {(nestedOpen, toggleNested) => row(nestedOpen, toggleNested)}
        </NestedFileNode>
      );
    }
    return (
      <DirectoryNode
        key={entry.path}
        entry={entry}
        depth={depth}
        compact={compact}
        renderEntry={renderEntry}
        onFocusEntry={setFocusedEntry}
        sortOrder={sortOrder}
        treeIndent={workbench.treeIndent}
        treeGuides={workbench.treeRenderIndentGuides}
        autoRevealPath={autoRevealPath}
        decorationForPath={decorationsBadges ? decorationFor : undefined}
        excludePatterns={excludePatterns}
        compactFolders={compactFolders}
        nestingPatterns={nestingPatterns}
        dragAndDrop={treeDragAndDrop}
        expandMode={treeExpandMode}
        horizontalScrolling={listHorizontalScrolling}
      />
    );
  };

  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: tree-wide drop/paste target; rows are the keyboard path
    <div
      ref={treeRef}
      className={cn('flex h-full min-h-0 w-full min-w-0 flex-col', !compact && 'bg-background')}
      onKeyDown={(event) => {
        // workbench.listKeyboardNavigation: Explorer type-ahead.
        if (dialog) return;
        const target = event.target as HTMLElement;
        if (target.closest('input, textarea, select, [contenteditable]')) return;
        const container = event.currentTarget;
        const clearMark = () => {
          container
            .querySelector('[data-keyboard-nav-match]')
            ?.removeAttribute('data-keyboard-nav-match');
        };
        if (event.key === 'Escape') {
          navBuffer.current.text = '';
          clearMark();
          return;
        }
        if (event.key.length !== 1 || event.ctrlKey || event.metaKey || event.altKey) return;
        navBuffer.current.text += event.key;
        if (navBuffer.current.timer) clearTimeout(navBuffer.current.timer);
        navBuffer.current.timer = setTimeout(() => {
          navBuffer.current.text = '';
          clearMark();
        }, 800);
        const buffer = navBuffer.current.text;
        if (listKeyboardNavigation === 'filter' && !compact) {
          setSearchInput(buffer);
          return;
        }
        const rows = [...container.querySelectorAll<HTMLElement>('[data-explorer-path]')];
        const index = keyboardNavMatch(
          buffer,
          rows.map((row) => row.dataset.explorerName ?? ''),
        );
        const row = index >= 0 ? rows[index] : undefined;
        if (!row) return;
        clearMark();
        if (listKeyboardNavigation === 'highlight') {
          row.setAttribute('data-keyboard-nav-match', '');
        }
        row.focus();
        row.scrollIntoView({ block: 'nearest' });
      }}
      onDragOver={(event) => {
        if (dragPath) event.preventDefault();
      }}
      onDrop={(event) => {
        const from = event.dataTransfer.getData('application/x-dockflow-file') || dragPath;
        setDragPath(null);
        setDropTargetPath(null);
        if (from) moveEntryTo(from, '');
      }}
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

      <ScrollArea
        className={cn(
          'min-h-0 min-w-0 flex-1',
          listHorizontalScrolling && '[&_[data-slot=scroll-area-viewport]]:overflow-x-auto',
        )}
      >
        <div className={cn('p-1.5 pb-3', listHorizontalScrolling ? 'min-w-max' : 'min-w-0')}>
          {searchQuery.length >= 2 ? (
            <WorkspaceSearchResults query={searchQuery} density={density} />
          ) : root.isPending ? (
            <div role="status" aria-label="Loading files" className="grid gap-2 p-2">
              <Skeleton className="h-4 w-2/3" />
              <Skeleton className="h-4 w-1/2" />
              <Skeleton className="h-4 w-3/4" />
            </div>
          ) : root.isError ? (
            <PanelError
              title="Could not list files"
              error={root.error}
              onRetry={() => void root.refetch()}
            />
          ) : visibleEntries(root.data.entries).length === 0 ? (
            <PanelEmpty
              icon={<FolderPlus />}
              title="Empty project"
              description="Create a file or folder to get started."
            >
              <div className="flex flex-wrap justify-center gap-2">
                <Button
                  size="sm"
                  onClick={() => openDialog({ kind: 'create-file', parentPath: '' })}
                >
                  <FilePlus2 /> New file
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => openDialog({ kind: 'create-folder', parentPath: '' })}
                >
                  <FolderPlus /> New folder
                </Button>
              </div>
            </PanelEmpty>
          ) : (
            groupNestedEntries(
              sortExplorerEntries(visibleEntries(root.data.entries), sortOrder),
              nestingPatterns,
            ).map(({ entry, nested }) => renderEntry(entry, 0, nested))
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
                    : dialog?.kind === 'move'
                      ? 'Move'
                      : 'Delete'}
            </DialogTitle>
            <DialogDescription>
              {dialog?.kind === 'delete'
                ? `Delete ${dialog.entry.path}${dialog.entry.type === 'directory' ? ' and everything inside it' : ''}? This cannot be undone.`
                : dialog?.kind === 'move'
                  ? `Move ${dialog.from} to ${dialog.to}?`
                  : dialog?.kind === 'rename'
                    ? `Rename ${dialog.entry.path}`
                    : `Created in ${dialog && 'parentPath' in dialog ? dialog.parentPath || 'project root' : 'project root'}`}
            </DialogDescription>
          </DialogHeader>
          {dialog && dialog.kind !== 'delete' && dialog.kind !== 'move' ? (
            <div className="grid gap-1.5">
              <Label htmlFor="file-dialog-name">Name</Label>
              <Input
                id="file-dialog-name"
                value={dialogValue}
                onChange={(event) => setDialogValue(event.target.value)}
                onFocus={(event) => {
                  // Select the stem so typing replaces the suggestion
                  // but keeps its extension.
                  const dot = dialogValue.lastIndexOf('.');
                  event.target.setSelectionRange(0, dot > 0 ? dot : dialogValue.length);
                }}
                onKeyDown={(event) => {
                  if (event.key === 'Enter') submitDialog();
                }}
                autoFocus
              />
              {dialog.kind === 'create-file' || dialog.kind === 'create-folder' ? (
                <p className="text-xs text-muted-foreground">{t('smartDefaultHint')}</p>
              ) : null}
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
                (dialog?.kind !== 'delete' && dialog?.kind !== 'move' && !dialogValue.trim())
              }
            >
              {dialog?.kind === 'delete'
                ? 'Delete'
                : dialog?.kind === 'move'
                  ? 'Move'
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
  onFocusEntry,
  sortOrder,
  treeIndent,
  treeGuides,
  autoRevealPath,
  decorationForPath,
  excludePatterns,
  compactFolders,
  nestingPatterns,
  dragAndDrop,
  expandMode,
  horizontalScrolling,
  labelPrefix,
}: {
  entry: FileEntry;
  depth: number;
  compact: boolean;
  renderEntry: (
    entry: FileEntry,
    depth: number,
    nested?: NestedEntry<FileEntry>[],
  ) => React.ReactNode;
  onFocusEntry: (entry: FileEntry) => void;
  sortOrder: ReturnType<typeof resolveExplorerSortOrder>;
  treeIndent: number;
  treeGuides: 'none' | 'always' | 'onHover';
  autoRevealPath: string | null;
  decorationForPath?: ((path: string) => string | undefined) | undefined;
  excludePatterns: readonly string[];
  compactFolders: boolean;
  nestingPatterns: readonly FileNestingPattern[] | null;
  dragAndDrop: TreeDragAndDrop;
  expandMode: TreeExpandMode;
  horizontalScrolling: boolean;
  /** explorer.compactFolders: joined names of the chain above this row. */
  labelPrefix?: string | undefined;
}) {
  const trpc = useTRPC();
  const [open, setOpen] = useState(false);
  // explorer.autoReveal: expand ancestors of the active file.
  useEffect(() => {
    if (autoRevealPath?.startsWith(`${entry.path}/`)) setOpen(true);
  }, [autoRevealPath, entry.path]);
  const children = useQuery({
    ...trpc.files.list.queryOptions({ path: entry.path }),
    // Compact folders must read the chain before the row can render.
    enabled: open || compactFolders,
  });
  const visibleChildren = (children.data?.entries ?? []).filter(
    (child) => !isExcludedPath(child.path, excludePatterns),
  );

  // explorer.compactFolders: a lone child folder joins this row's label
  // (a/b/c) and the deepest folder owns the row, its children and drops.
  if (compactFolders && children.data) {
    const only = compactFolderChild(visibleChildren);
    if (only) {
      return (
        <DirectoryNode
          entry={only}
          depth={depth}
          compact={compact}
          renderEntry={renderEntry}
          onFocusEntry={onFocusEntry}
          sortOrder={sortOrder}
          treeIndent={treeIndent}
          treeGuides={treeGuides}
          autoRevealPath={autoRevealPath}
          decorationForPath={decorationForPath}
          excludePatterns={excludePatterns}
          compactFolders={compactFolders}
          nestingPatterns={nestingPatterns}
          dragAndDrop={dragAndDrop}
          expandMode={expandMode}
          horizontalScrolling={horizontalScrolling}
          labelPrefix={labelPrefix ? `${labelPrefix}/${entry.name}` : entry.name}
        />
      );
    }
  }

  const label = labelPrefix ? `${labelPrefix}/${entry.name}` : entry.name;
  const decoration = decorationForPath?.(entry.path);
  const isDropTarget = dragAndDrop.dropTargetPath === entry.path;
  const doubleClickExpand = expandMode === 'doubleClick';

  const row = (
    <button
      type="button"
      data-explorer-path={entry.path}
      data-explorer-name={entry.name}
      {...ctxAttrs('folder', { path: entry.path, name: entry.name, label })}
      data-tree-row
      data-compact={compact || undefined}
      draggable
      onDragStart={(event) => dragAndDrop.onDragStartEntry(event, entry)}
      onDragOver={(event) => dragAndDrop.onDragOverFolder(event, entry.path)}
      onDragLeave={() => dragAndDrop.onDragLeaveFolder(entry.path)}
      onDrop={(event) => dragAndDrop.onDropOnFolder(event, entry.path)}
      onClick={() => onFocusEntry(entry)}
      onDoubleClick={doubleClickExpand ? () => setOpen((value) => !value) : undefined}
      aria-expanded={open}
      aria-label={label}
      data-compact-folder={labelPrefix ? '' : undefined}
      className={cn(
        'flex w-full min-w-0 items-center text-left hover:bg-accent',
        isDropTarget && 'bg-accent text-accent-foreground outline outline-1 outline-ring',
      )}
      style={{
        paddingLeft: `${depth * treeIndent + 8}px`,
        ...treeGuideStyle(depth, treeIndent, treeGuides),
      }}
    >
      {/* Twistie always toggles on single click, even in doubleClick mode. */}
      <span
        aria-hidden
        onClick={
          doubleClickExpand
            ? (event) => {
                event.stopPropagation();
                setOpen((value) => !value);
              }
            : undefined
        }
        onDoubleClick={doubleClickExpand ? (event) => event.stopPropagation() : undefined}
        className="shrink-0"
      >
        <ChevronRight
          className={cn('size-3.5 shrink-0 transition-transform', open && 'rotate-90')}
        />
      </span>
      <FolderTypeIcon name={entry.name} open={open} />
      <span className={horizontalScrolling ? 'whitespace-nowrap' : 'min-w-0 truncate'}>
        {label}
      </span>
      {entry.symlink ? (
        <span
          className="ml-auto shrink-0 text-[10px] text-muted-foreground"
          aria-label="Symbolic link"
        >
          ↗
        </span>
      ) : null}
      {decoration ? (
        <span className="ml-auto shrink-0 font-mono text-[10px] text-muted-foreground">
          {decoration}
        </span>
      ) : null}
    </button>
  );
  const content = children.isPending ? (
    <Skeleton className="mx-2 my-1 h-4 w-1/2" />
  ) : children.isError ? (
    <p className="px-2 py-1 text-xs text-destructive">{children.error.message}</p>
  ) : visibleChildren.length === 0 ? (
    <p
      className="py-1 text-xs text-muted-foreground"
      style={{ paddingLeft: `${depth * treeIndent + 36}px` }}
    >
      empty
    </p>
  ) : (
    groupNestedEntries(sortExplorerEntries(visibleChildren, sortOrder), nestingPatterns).map(
      ({ entry: child, nested }) => renderEntry(child, depth + 1, nested),
    )
  );

  if (doubleClickExpand) {
    return (
      <div className="min-w-0">
        {row}
        {open ? content : null}
      </div>
    );
  }
  return (
    <Collapsible open={open} onOpenChange={setOpen} className="min-w-0">
      <CollapsibleTrigger render={row} />
      <CollapsibleContent className="min-w-0">{content}</CollapsibleContent>
    </Collapsible>
  );
}

/** Group sorted siblings under nesting parents when file nesting is on. */
function groupNestedEntries(
  entries: FileEntry[],
  nestingPatterns: readonly FileNestingPattern[] | null,
): NestedEntry<FileEntry>[] {
  return nestingPatterns
    ? nestFileEntries(entries, nestingPatterns)
    : entries.map((entry) => ({ entry, nested: [] }));
}

function nestedContainsPath(nested: NestedEntry<FileEntry>[], path: string): boolean {
  return nested.some((node) => node.entry.path === path || nestedContainsPath(node.nested, path));
}

/**
 * explorer.fileNesting: a parent file row with collapsible nested
 * children. Clicking the row opens the file and toggles the children;
 * auto-reveal expands a parent hiding the active file.
 */
function NestedFileNode({
  nested,
  depth,
  renderEntry,
  autoRevealPath,
  children,
}: {
  nested: NestedEntry<FileEntry>[];
  depth: number;
  renderEntry: (
    entry: FileEntry,
    depth: number,
    nested?: NestedEntry<FileEntry>[],
  ) => React.ReactNode;
  autoRevealPath: string | null;
  children: (open: boolean, toggle: () => void) => React.ReactNode;
}) {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (autoRevealPath && nestedContainsPath(nested, autoRevealPath)) setOpen(true);
  }, [autoRevealPath, nested]);
  return (
    <div className="min-w-0">
      {children(open, () => setOpen((value) => !value))}
      {open ? nested.map((node) => renderEntry(node.entry, depth + 1, node.nested)) : null}
    </div>
  );
}
  nestExplorerEntries,
} from '@/lib/workbench-options/nest-explorer-entries';
/** Git decoration letter → dedicated theme var (§29 batch 3). */
const GIT_DECORATION_COLORS: Record<string, string> = {
  M: 'var(--git-decoration-modified-foreground)',
  R: 'var(--git-decoration-modified-foreground)',
  T: 'var(--git-decoration-modified-foreground)',
  A: 'var(--git-decoration-added-foreground)',
  D: 'var(--git-decoration-deleted-foreground)',
  U: 'var(--git-decoration-untracked-foreground)',
  C: 'var(--git-decoration-conflicting-foreground)',
  '!': 'var(--git-decoration-ignored-foreground)',
};
  const fileNestingPatternsSetting = useSetting('explorer.fileNesting.patterns');
  const fileNestingPatterns = fileNestingEnabled
    ? parseFileNestingPatterns(fileNestingPatternsSetting)
    : [];
  const fileNestingExpand = useSetting<boolean>('explorer.fileNesting.expand') !== false;
  const [nestingToggles, setNestingToggles] = useState<ReadonlyMap<string, boolean>>(new Map());
    if (!autoReveal || !selectedFile) return;
    const timer = setTimeout(() => {
      document
        .querySelector(`[data-explorer-path="${CSS.escape(selectedFile)}"]`)
        ?.scrollIntoView({ block: 'nearest' });
    }, 150);
  }, [autoReveal, selectedFile]);
    nestedChildren: FileEntry[] = [],
      const nestingOpen = nestingToggles.get(entry.path) ?? fileNestingExpand;
      const row = (
          data-highlight-active={selectedFile === entry.path || undefined}
            'flex w-full min-w-0 items-center gap-1.5 rounded-md px-2 text-left hover:bg-accent',
            compact ? 'py-0.5 text-[13px]' : 'py-1.5 text-sm',
            selectedFile === entry.path && 'bg-accent text-accent-foreground',
            paddingLeft: `${depth * workbench.treeIndent + (nestedChildren.length > 0 ? 8 : 22)}px`,
            ...(workbench.treeRenderIndentGuides !== 'none' && depth > 0
              ? {
                  backgroundImage: `repeating-linear-gradient(to right, transparent 0, transparent ${workbench.treeIndent - 1}px, var(--tree-indent-guides-stroke) ${workbench.treeIndent - 1}px, var(--tree-indent-guides-stroke) ${workbench.treeIndent}px)`,
                  backgroundSize: `${depth * workbench.treeIndent}px 100%`,
                  backgroundRepeat: 'no-repeat',
                  backgroundPosition: '8px 0',
                }
              : {}),
          {nestedChildren.length > 0 ? (
            <span
              aria-hidden
              onClick={(event) => {
                setNestingToggles((prev) => new Map(prev).set(entry.path, !nestingOpen));
              }}
              className="shrink-0"
              <ChevronRight
                className={cn('size-3.5 shrink-0 transition-transform', nestingOpen && 'rotate-90')}
              decorationsColors && decorationFor(entry.path) === 'D' && 'line-through',
            style={
              decorationsColors && decorationFor(entry.path)
                ? { color: GIT_DECORATION_COLORS[decorationFor(entry.path) ?? 'M'] }
                : undefined
            }
            <span
              className="ml-auto shrink-0 font-mono text-[10px]"
              style={{ color: GIT_DECORATION_COLORS[decorationFor(entry.path) ?? 'M'] }}
      if (nestedChildren.length === 0) return row;
        <div key={entry.path} className="min-w-0">
          {row}
          {nestingOpen ? nestedChildren.map((child) => renderEntry(child, depth + 1)) : null}
        autoRevealPath={autoReveal ? selectedFile : null}
        fileNestingPatterns={fileNestingPatterns}
            nestExplorerEntries(
              fileNestingPatterns,
            ).map((row) => renderEntry(row.entry, 0, row.children))
  fileNestingPatterns,
  renderEntry: (entry: FileEntry, depth: number, nestedChildren?: FileEntry[]) => React.ReactNode;
  fileNestingPatterns: ReturnType<typeof parseFileNestingPatterns>;
          fileNestingPatterns={fileNestingPatterns}
        'flex w-full min-w-0 items-center gap-1.5 rounded-md px-2 text-left hover:bg-accent',
        compact ? 'py-0.5 text-[13px]' : 'py-1.5 text-sm',
      style={{ paddingLeft: `${depth * treeIndent + 8}px` }}
        <span
          className="ml-auto shrink-0 font-mono text-[10px]"
          style={{ color: GIT_DECORATION_COLORS[decoration] }}
    nestExplorerEntries(sortExplorerEntries(visibleChildren, sortOrder), fileNestingPatterns).map(
      (row) => renderEntry(row.entry, depth + 1, row.children),
