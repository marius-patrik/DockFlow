import { useQuery, useQueryClient } from '@tanstack/react-query';
import { cn } from 'cn';
import {
  ClipboardPaste,
  Columns3,
  Copy,
  Eye,
  EyeOff,
  FilePlus2,
  LayoutGrid,
  ListTree,
  Music2,
  Scissors,
  Star,
  Trash2,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ChevronRight, FolderPlus, SquarePen } from '@/components/AnimatedIcon';
import { AppSearchInput } from '@/components/AppSearchInput';
import { isUnauthorized } from '@/components/is-unauthorized';
import { PanelError } from '@/components/panel-error';
import { TeachEmptyState } from '@/components/panel-states/TeachEmptyState';
import { setFileTreeActions } from '@/components/set-file-tree-actions';
import { SignInRequired } from '@/components/sign-in-required';
import { Tip } from '@/components/Tip';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Skeleton } from '@/components/ui/skeleton';
import { toast } from '@/components/ui/toast';
import { type DensityVariant, WorkspaceSearchResults } from '@/components/WorkspaceSearch';
import { useSession } from '@/lib/auth-client';
import { fireAndForget } from '@/lib/caught-error/fire-and-forget';
import { ignoreCaughtError } from '@/lib/caught-error/ignore-caught-error';
import {
  getFileClipboard,
  setFileClipboard,
  useFileClipboard,
  writeClipboardText,
} from '@/lib/clipboard';
import { requestConfirm } from '@/lib/confirm/request-confirm';
import { confirmDestructiveEnabled } from '@/lib/confirm-destructive-enabled';
import { ctxAttrs } from '@/lib/ctx-attrs';
import { canDropFileEntry } from '@/lib/file-tree/can-drop-file-entry';
import { explorerActionGroup } from '@/lib/file-tree/explorer-action-group';
import { fileHoverPreviewLines } from '@/lib/file-tree/file-hover-preview';
import { parseFileFavourites } from '@/lib/file-tree/parse-file-favourites';
import { parseFileTags } from '@/lib/file-tree/parse-file-tags';
import { resolveInlineEdit } from '@/lib/file-tree/resolve-inline-edit';
import { setFileTags } from '@/lib/file-tree/set-file-tags';
import { toggleFileFavourite } from '@/lib/file-tree/toggle-file-favourite';
import { toggleFileSelection } from '@/lib/file-tree/toggle-file-selection';
import { validateFileEntryName } from '@/lib/file-tree/validate-file-entry-name';
import { FileTypeIcon } from '@/lib/file-type-icon';
import { isBinaryFileName } from '@/lib/is-binary-file-name';
import { isMusicAudioPath } from '@/lib/is-music-audio-path';
import { createIntentPrefetch } from '@/lib/perf/create-intent-prefetch';
import { suggestFileName } from '@/lib/smart-defaults/suggest-file-name';
import { suggestFolderName } from '@/lib/smart-defaults/suggest-folder-name';
import type { ToolbarAction } from '@/lib/toolbar';
import { useTRPC } from '@/lib/trpc';
import { updateSettingsValues } from '@/lib/update-settings-values';
import { useAppSearchInputVisible } from '@/lib/use-app-search-input';
import { useContextActions } from '@/lib/use-context-actions';
import { useSetting } from '@/lib/use-setting';
import { useToolbarFocus } from '@/lib/use-toolbar-focus';
import { incrementalName } from '@/lib/workbench-options/incremental-name';
import { isExcludedPath } from '@/lib/workbench-options/is-excluded-path';
import { keyboardNavMatch } from '@/lib/workbench-options/keyboard-nav-match';
import type { NestedEntry } from '@/lib/workbench-options/nest-file-entries';
import { parseFileNestingPatterns } from '@/lib/workbench-options/parse-file-nesting-patterns';
import { parseFilesExclude } from '@/lib/workbench-options/parse-files-exclude';
import { resolveExplorerSortOrder } from '@/lib/workbench-options/resolve-explorer-sort-order';
import { resolveIncrementalNaming } from '@/lib/workbench-options/resolve-incremental-naming';
import { resolveListKeyboardNavigation } from '@/lib/workbench-options/resolve-list-keyboard-navigation';
import { resolveTreeExpandMode } from '@/lib/workbench-options/resolve-tree-expand-mode';
import { resolveWorkbenchOptions } from '@/lib/workbench-options/resolve-workbench-options';
import { sortExplorerEntries } from '@/lib/workbench-options/sort-explorer-entries';
import { useAppStore } from '@/store/app-store';
import { useActiveFilePath } from '@/store/use-active-file-path';
import { ChunkedRows } from './ChunkedRows';
import { DirectoryNode } from './directory-node';
import { FileTreeDialog } from './FileTreeDialog';
import { useFileTreeMutations } from './FileTreeMutations';
import {
  type DialogState,
  type FileEntry,
  GIT_DECORATION_COLORS,
  type TreeDragAndDrop,
} from './FileTreeShared';
import { FileTreeViews } from './FileTreeViews';
import { groupNestedEntries } from './group-nested-entries';
import { joinPath } from './join-path';
import { NestedFileNode } from './nested-file-node';
import { parentOf } from './parent-of';
import { treeGuideStyle } from './tree-guide-style';

export { getFileTreeActions } from './get-file-tree-actions';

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
  const { t, i18n } = useTranslation();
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
  const treeRef = useRef<HTMLElement>(null);
  // §10 intent prefetch: dwelling on a file row warms its contents
  // (server read cap is 1 MB) so the click opens from cache.
  const intentPrefetch = useRef(createIntentPrefetch()).current;
  const prefetchFile = (entry: FileEntry) => {
    if (entry.size > 1_000_000 || isBinaryFileName(entry.name)) return;
    intentPrefetch.schedule(`file:${entry.path}`, () =>
      queryClient.prefetchQuery(trpc.files.read.queryOptions({ path: entry.path })),
    );
  };
  const [dialog, setDialog] = useState<DialogState>(null);
  const [dialogValue, setDialogValue] = useState('');
  const dialogToken = useRef(0);
  const [searchInput, setSearchInput] = useState('');
  const showSearchInput = useAppSearchInputVisible() || searchInput.length > 0;
  const [searchQuery, setSearchQuery] = useState('');
  const [focusedEntry, setFocusedEntry] = useState<FileEntry | null>(null);
  const [selectedPaths, setSelectedPaths] = useState<ReadonlySet<string>>(new Set());
  type InlineEdit =
    | { kind: 'create-file' | 'create-folder'; parentPath: string; value: string }
    | { kind: 'rename'; entry: FileEntry; value: string };
  const [inlineEdit, setInlineEdit] = useState<InlineEdit | null>(null);
  const [inlineError, setInlineError] = useState<string | null>(null);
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
  const fileNestingExpand = useSetting<boolean>('explorer.fileNesting.expand') !== false;
  const confirmDragAndDrop = useSetting<boolean>('explorer.confirmDragAndDrop') !== false;
  const inlineEditing = useSetting<boolean>('explorer.inlineEditing') !== false;
  const showHidden = useSetting<boolean>('explorer.showHiddenFiles') !== false;
  const hoverPreview = useSetting<boolean>('explorer.hoverPreview') !== false;
  const viewModeSetting = useSetting<string>('explorer.viewMode');
  const viewMode =
    viewModeSetting === 'gallery' || viewModeSetting === 'columns' ? viewModeSetting : 'tree';
  const favourites = parseFileFavourites(useSetting('explorer.favourites'));
  const fileTags = parseFileTags(useSetting('explorer.fileTags'));
  const toggleFavourite = (path: string) =>
    updateSettingsValues({
      'explorer.favourites': JSON.stringify(toggleFileFavourite(favourites, path)),
    });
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
  const [invalidDropTargetPath, setInvalidDropTargetPath] = useState<string | null>(null);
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
    entries.filter(
      (entry) =>
        (showHidden || !entry.name.startsWith('.')) &&
        (excludePatterns.length === 0 || !isExcludedPath(entry.path, excludePatterns)),
    );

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

  const {
    invalidate,
    create,
    rename,
    remove,
    importMusic,
    sendToMusic,
    pasteFilesInto,
    pasteOsFiles,
  } = useFileTreeMutations({ setDialog, openFile });

  const root = useQuery({
    ...trpc.files.list.queryOptions({}),
    enabled: Boolean(session),
  });

  if (!compact) {
    setFileTreeActions({
      newFile: () => openDialog({ kind: 'create-file', parentPath: '' }),
      newFolder: () => openDialog({ kind: 'create-folder', parentPath: '' }),
      refresh: () => void invalidate(),
    });
  }

  /** explorer.confirmDragAndDrop: ask first when the setting is on. */
  const moveEntryTo = (from: string, targetDir: string) => {
    const name = from.split('/').pop() ?? from;
    const to = joinPath(targetDir, name);
    if (to === from) return;
    const verdict = canDropFileEntry(from, targetDir);
    if (!verdict.ok) {
      toast.add({ title: verdict.reason ?? 'Cannot move there' });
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
    invalidDropTargetPath,
    dragPath,
    onDragStartEntry: (event, entry) => {
      setDragPath(entry.path);
      event.dataTransfer.setData('application/x-dockflow-file', entry.path);
      event.dataTransfer.effectAllowed = 'move';
    },
    onDragOverFolder: (event, path) => {
      if (!dragPath) return;
      event.stopPropagation();
      if (!canDropFileEntry(dragPath, path).ok) {
        event.dataTransfer.dropEffect = 'none';
        setDropTargetPath((current) => (current === path ? null : current));
        setInvalidDropTargetPath(path);
        return;
      }
      event.preventDefault();
      event.dataTransfer.dropEffect = 'move';
      setInvalidDropTargetPath(null);
      setDropTargetPath(path);
    },
    onDragLeaveFolder: (path) => {
      setDropTargetPath((current) => (current === path ? null : current));
      setInvalidDropTargetPath((current) => (current === path ? null : current));
    },
    onDropOnFolder: (event, path) => {
      event.preventDefault();
      event.stopPropagation();
      const from = event.dataTransfer.getData('application/x-dockflow-file') || dragPath;
      setDragPath(null);
      setDropTargetPath(null);
      setInvalidDropTargetPath(null);
      if (from) moveEntryTo(from, path);
    },
  };

  const openDialog = (state: NonNullable<DialogState>) => {
    if (
      inlineEditing &&
      (state.kind === 'create-file' || state.kind === 'create-folder' || state.kind === 'rename')
    ) {
      setInlineError(null);
      if (state.kind === 'rename') {
        setInlineEdit({ kind: 'rename', entry: state.entry, value: state.entry.name });
        return;
      }
      // Only the create kinds carry parentPath (the rename check above
      // cannot narrow the union: rename shares its member with
      // delete/tags).
      if (!('parentPath' in state)) return;
      const kind = state.kind === 'create-file' ? 'file' : 'folder';
      const activeFileName = selectedFile?.split('/').pop();
      const generic =
        incrementalNaming === 'disabled'
          ? ''
          : incrementalNaming === 'simple'
            ? incrementalName(kind)
            : kind === 'file'
              ? suggestFileName({ activeFileName })
              : suggestFolderName();
      setInlineEdit({ kind: state.kind, parentPath: state.parentPath, value: generic });
      if (incrementalNaming !== 'disabled') {
        void queryClient
          .fetchQuery(
            trpc.files.list.queryOptions(state.parentPath ? { path: state.parentPath } : {}),
          )
          .then((data) => {
            const suggestion =
              incrementalNaming === 'simple'
                ? incrementalName(kind, data.entries)
                : kind === 'file'
                  ? suggestFileName({ siblings: data.entries, activeFileName })
                  : suggestFolderName(data.entries);
            setInlineEdit((current) =>
              current &&
              current.kind === state.kind &&
              'parentPath' in current &&
              current.parentPath === state.parentPath &&
              current.value === generic
                ? { ...current, value: suggestion }
                : current,
            );
          })
          .catch((error) => {
            ignoreCaughtError(
              'suggest inline file name',
              error,
              'the generic name is already shown',
            );
          });
      }
      return;
    }
    if (state.kind === 'delete' && (!confirmDelete || !confirmDestructiveEnabled())) {
      remove.mutate({ path: state.entry.path });
      return;
    }
    setDialog(state);
    dialogToken.current += 1;
    if (state.kind !== 'create-file' && state.kind !== 'create-folder') {
      setDialogValue(
        state.kind === 'rename'
          ? state.entry.name
          : state.kind === 'tags'
            ? (fileTags[state.entry.path] ?? []).join(', ')
            : '',
      );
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
      .catch((error) => {
        ignoreCaughtError('suggest dialog file name', error, 'the generic name is already shown');
      });
  };

  const submitDialog = () => {
    if (!dialog) return;
    const value = dialogValue.trim();
    if (
      dialog.kind === 'create-file' ||
      dialog.kind === 'create-folder' ||
      dialog.kind === 'rename'
    ) {
      const nameError = validateFileEntryName(value);
      if (nameError) {
        toast.add({ title: 'Invalid name', description: nameError });
        return;
      }
    }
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
    } else if (dialog.kind === 'tags') {
      updateSettingsValues({
        'explorer.fileTags': JSON.stringify(setFileTags(fileTags, dialog.entry.path, value)),
      });
      setDialog(null);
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
    const bulk: ToolbarAction[] =
      selectedPaths.size > 1 && selectedPaths.has(entry.path)
        ? [
            {
              id: 'file.bulk-copy',
              label: `Copy ${selectedPaths.size} items`,
              icon: Copy,
              onSelect: () => setFileClipboard({ paths: [...selectedPaths], mode: 'copy' }),
            },
            {
              id: 'file.bulk-cut',
              label: `Cut ${selectedPaths.size} items`,
              icon: Scissors,
              onSelect: () => setFileClipboard({ paths: [...selectedPaths], mode: 'cut' }),
            },
            {
              id: 'file.bulk-delete',
              label: `Delete ${selectedPaths.size} items`,
              icon: Trash2,
              destructive: true,
              onSelect: () => {
                const paths = [...selectedPaths];
                fireAndForget(
                  'confirm bulk file deletion',
                  requestConfirm({
                    title: `Delete ${paths.length} items?`,
                    description: paths.join(', '),
                    actionLabel: 'Delete items',
                    cancelLabel: 'Keep items',
                    destructive: true,
                  }).then((confirmed) => {
                    if (!confirmed) return;
                    for (const path of paths) remove.mutate({ path });
                    setSelectedPaths(new Set());
                  }),
                );
              },
            },
          ]
        : [];
    // Consolidated menu: primary verbs top-level, secondary actions in
    // New / Organize / Music submenus (explorerActionGroup defaults;
    // general.contextMenu config regroups freely). A multi-selection's
    // bulk copy/cut/delete replace the single-item duplicates.
    const actions: ToolbarAction[] = [
      ...bulk,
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
      ...(bulk.length === 0
        ? [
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
          ]
        : []),
      {
        id: 'file.paste',
        label: 'Paste',
        icon: ClipboardPaste,
        disabled: !fileClipboard,
        disabledReason: fileClipboard ? undefined : 'Copy or cut a file first',
        onSelect: () => void pasteFilesInto(parentPath),
      },
      {
        id: 'file.copy-path',
        label: 'Copy path',
        onSelect: () => void writeClipboardText(entry.path, { source: 'File path' }),
      },
      {
        id: 'file.favourite',
        label: favourites.includes(entry.path)
          ? t('panelStates.removeFavourite')
          : t('panelStates.addFavourite'),
        icon: Star,
        onSelect: () => toggleFavourite(entry.path),
      },
      {
        id: 'file.tags',
        label: t('panelStates.editTags'),
        onSelect: () => openDialog({ kind: 'tags', entry }),
      },
      {
        id: 'file.rename',
        label: 'Rename',
        icon: SquarePen,
        separatorBefore: true,
        onSelect: () => openDialog({ kind: 'rename', entry }),
      },
      ...(bulk.length === 0
        ? [
            {
              id: 'file.delete',
              label: 'Delete',
              icon: Trash2,
              destructive: true,
              onSelect: () => openDialog({ kind: 'delete', entry }),
            },
          ]
        : []),
    ];
    return actions.map((action) => ({ ...action, group: explorerActionGroup(action.id) }));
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

  const commitInlineEdit = () => {
    if (!inlineEdit) return;
    const verdict = resolveInlineEdit(
      inlineEdit.value,
      inlineEdit.kind === 'rename' ? inlineEdit.entry.name : undefined,
    );
    if (!verdict.ok) {
      setInlineError(verdict.error);
      return;
    }
    const edit = inlineEdit;
    setInlineEdit(null);
    setInlineError(null);
    if (verdict.unchanged) return;
    if (edit.kind === 'rename') {
      rename.mutate({
        from: edit.entry.path,
        to: joinPath(parentOf(edit.entry.path), verdict.name),
      });
    } else {
      create.mutate({
        path: joinPath(edit.parentPath, verdict.name),
        type: edit.kind === 'create-file' ? 'file' : 'directory',
      });
    }
  };
  const inlineEditorNode = inlineEdit ? (
    <div className="grid min-w-0 gap-0.5 px-1.5 py-0.5" data-inline-edit>
      <Input
        value={inlineEdit.value}
        aria-label={inlineEdit.kind === 'rename' ? 'Rename' : 'Name'}
        aria-invalid={inlineError ? true : undefined}
        className="h-6 text-sm"
        autoFocus
        onFocus={(event) => {
          const dot = inlineEdit.value.lastIndexOf('.');
          event.target.setSelectionRange(0, dot > 0 ? dot : inlineEdit.value.length);
        }}
        onChange={(event) => {
          setInlineEdit({ ...inlineEdit, value: event.target.value });
          setInlineError(null);
        }}
        onKeyDown={(event) => {
          event.stopPropagation();
          if (event.key === 'Enter') commitInlineEdit();
          if (event.key === 'Escape') {
            setInlineEdit(null);
            setInlineError(null);
          }
        }}
        onBlur={() => {
          const verdict = resolveInlineEdit(
            inlineEdit.value,
            inlineEdit.kind === 'rename' ? inlineEdit.entry.name : undefined,
          );
          if (verdict.ok) commitInlineEdit();
          else {
            setInlineEdit(null);
            setInlineError(null);
          }
        }}
      />
      {inlineError ? <p className="text-xs text-destructive">{inlineError}</p> : null}
    </div>
  ) : null;
  const inlineEditor = inlineEdit
    ? {
        renamePath: inlineEdit.kind === 'rename' ? inlineEdit.entry.path : undefined,
        createParentPath: inlineEdit.kind === 'rename' ? undefined : inlineEdit.parentPath,
        node: inlineEditorNode,
      }
    : null;

  const hoverWrap = (node: React.ReactNode, entry: FileEntry) =>
    hoverPreview ? (
      <Tip
        key={entry.path}
        side="right"
        content={
          <span className="grid gap-0.5">
            {fileHoverPreviewLines(
              {
                ...entry,
                gitStatus: decorationFor(entry.path),
                tags: fileTags[entry.path],
                favourite: favourites.includes(entry.path),
              },
              i18n.language,
            ).map((line) => (
              <span key={line} className="break-all">
                {line}
              </span>
            ))}
          </span>
        }
      >
        {node as React.ReactElement}
      </Tip>
    ) : (
      node
    );

  const renderEntry = (
    entry: FileEntry,
    depth: number,
    nested: NestedEntry<FileEntry>[] = [],
  ): React.ReactNode => {
    if (entry.type === 'file') {
      if (inlineEditor?.renamePath === entry.path) return inlineEditor.node;
      const row = (nestedOpen: boolean, toggleNested?: () => void) => (
        <Button
          variant="row"
          size="none"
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
            setInvalidDropTargetPath(null);
          }}
          aria-expanded={nested.length > 0 ? nestedOpen : undefined}
          onMouseEnter={() => prefetchFile(entry)}
          onMouseLeave={() => intentPrefetch.cancel(`file:${entry.path}`)}
          onFocus={() => prefetchFile(entry)}
          onBlur={() => intentPrefetch.cancel(`file:${entry.path}`)}
          aria-pressed={selectedPaths.has(entry.path) || undefined}
          data-multi-selected={selectedPaths.has(entry.path) || undefined}
          onClick={(event) => {
            setFocusedEntry(entry);
            if (event.metaKey || event.ctrlKey) {
              setSelectedPaths((current) => toggleFileSelection(current, entry.path, true));
              return;
            }
            setSelectedPaths(toggleFileSelection(selectedPaths, entry.path, false));
            openFile(entry.path);
            toggleNested?.();
          }}
          onDoubleClick={() => openFile(entry.path, { permanent: true })}
          data-compact={compact || undefined}
          className={cn(
            'flex w-full min-w-0 items-center text-start hover:bg-(--list-inactive-selection-background)',
            selectedPaths.size > 1 &&
              selectedPaths.has(entry.path) &&
              'outline outline-(length:--border-width) -outline-offset-1 outline-ring',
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
              'min-w-0 flex-1 text-start',
              listHorizontalScrolling ? 'whitespace-nowrap' : 'truncate',
              decorationsColors &&
                decorationFor(entry.path) &&
                (decorationFor(entry.path) === 'U'
                  ? 'text-success'
                  : decorationFor(entry.path) === 'D'
                    ? 'text-destructive line-through'
                    : 'text-warning'),
            )}
            style={
              decorationsColors && decorationFor(entry.path)
                ? { color: GIT_DECORATION_COLORS[decorationFor(entry.path) ?? 'M'] }
                : undefined
            }
          >
            {entry.name}
          </span>
          {favourites.includes(entry.path) ? (
            <Star
              className="ms-auto size-3 shrink-0 fill-current text-warning"
              aria-label={t('panelStates.favourites')}
            />
          ) : null}
          {(fileTags[entry.path] ?? []).map((tag) => (
            <span
              key={tag}
              className="shrink-0 rounded-full bg-accent px-1.5 py-0.5 text-mini text-accent-foreground"
            >
              {tag}
            </span>
          ))}
          {entry.symlink ? (
            <span
              role="img"
              className="ms-auto shrink-0 text-mini text-muted-foreground"
              aria-label="Symbolic link"
            >
              ↗
            </span>
          ) : null}
          {decorationsBadges && decorationFor(entry.path) ? (
            <span
              className="ms-auto w-3 shrink-0 text-center font-mono text-mini"
              style={{ color: GIT_DECORATION_COLORS[decorationFor(entry.path) ?? 'M'] }}
            >
              {decorationFor(entry.path)}
            </span>
          ) : null}
        </Button>
      );
      if (nested.length === 0) return hoverWrap(row(false), entry);
      return (
        <NestedFileNode
          key={entry.path}
          nested={nested}
          depth={depth}
          renderEntry={renderEntry}
          autoRevealPath={autoRevealPath}
          initialOpen={fileNestingExpand}
        >
          {(nestedOpen, toggleNested) => hoverWrap(row(nestedOpen, toggleNested), entry)}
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
        showHidden={showHidden}
        hoverPreview={hoverPreview}
        inlineEditor={inlineEditor}
        favourites={favourites}
        fileTags={fileTags}
      />
    );
  };

  return (
    // Labelled region: the handlers below are delegation for the rows
    // inside (type-ahead, tree-wide drop/paste target); rows themselves
    // are the keyboard-focusable elements.
    <section
      ref={treeRef}
      aria-label={compact ? 'Sidebar file explorer' : 'File explorer'}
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
        if (dragPath && canDropFileEntry(dragPath, '').ok) event.preventDefault();
      }}
      onDrop={(event) => {
        const from = event.dataTransfer.getData('application/x-dockflow-file') || dragPath;
        setDragPath(null);
        setDropTargetPath(null);
        setInvalidDropTargetPath(null);
        if (from) moveEntryTo(from, '');
      }}
      onPaste={(event) => {
        const files = [...event.clipboardData.files];
        if (files.length > 0) {
          event.preventDefault();
          fireAndForget('paste os files into file tree', pasteOsFiles(files));
        } else if (
          getFileClipboard() &&
          !(event.target as HTMLElement).closest('input, textarea')
        ) {
          event.preventDefault();
          fireAndForget('paste files into file tree', pasteFilesInto(''));
        }
      }}
    >
      {!compact ? (
        <div className="flex items-center justify-end gap-1 p-2 pb-1">
          {showSearchInput ? (
            <AppSearchInput
              value={searchInput}
              onValueChange={setSearchInput}
              placeholder="Search files…"
              className="flex-1"
            />
          ) : null}
          <Tip
            content={t(showHidden ? 'panelStates.hideHiddenFiles' : 'panelStates.showHiddenFiles')}
          >
            <Button
              size="icon"
              variant="ghost"
              className="size-8 shrink-0"
              aria-pressed={showHidden}
              aria-label={t(
                showHidden ? 'panelStates.hideHiddenFiles' : 'panelStates.showHiddenFiles',
              )}
              data-show-hidden={showHidden || undefined}
              onClick={() => updateSettingsValues({ 'explorer.showHiddenFiles': !showHidden })}
            >
              {showHidden ? <Eye className="size-4" /> : <EyeOff className="size-4" />}
            </Button>
          </Tip>
          {(
            [
              ['tree', ListTree, 'panelStates.viewTree'],
              ['gallery', LayoutGrid, 'panelStates.viewGallery'],
              ['columns', Columns3, 'panelStates.viewColumns'],
            ] as const
          ).map(([mode, Icon, labelKey]) => (
            <Tip key={mode} content={t(labelKey)}>
              <Button
                size="icon"
                variant="ghost"
                className="size-8 shrink-0"
                aria-pressed={viewMode === mode}
                aria-label={t(labelKey)}
                data-highlight-active={viewMode === mode || undefined}
                onClick={() => updateSettingsValues({ 'explorer.viewMode': mode })}
              >
                <Icon className="size-4" />
              </Button>
            </Tip>
          ))}
        </div>
      ) : null}

      {viewMode !== 'tree' && !compact && searchQuery.length < 2 ? (
        <FileTreeViews
          mode={viewMode}
          showHidden={showHidden}
          favourites={favourites}
          tags={fileTags}
          onToggleFavourite={toggleFavourite}
          onOpenFile={openFile}
        />
      ) : (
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
            ) : visibleEntries(root.data.entries).length === 0 &&
              inlineEditor?.createParentPath !== '' ? (
              <TeachEmptyState
                icon={<FolderPlus />}
                title={t('panelStates.emptyProjectTitle')}
                purpose={t('panelStates.emptyProjectPurpose')}
                primary={{
                  label: t('panelStates.newFile'),
                  onAction: () => openDialog({ kind: 'create-file', parentPath: '' }),
                }}
                secondary={{
                  label: t('panelStates.newFolder'),
                  onAction: () => openDialog({ kind: 'create-folder', parentPath: '' }),
                }}
              />
            ) : (
              <>
                {inlineEditor?.createParentPath === '' ? inlineEditor.node : null}
                <ChunkedRows
                  rows={groupNestedEntries(
                    sortExplorerEntries(
                      visibleEntries(root.data.entries),
                      sortOrder,
                      i18n.language,
                    ),
                    nestingPatterns,
                  ).map(({ entry, nested }) => renderEntry(entry, 0, nested))}
                />
              </>
            )}
          </div>
        </ScrollArea>
      )}
      <FileTreeDialog
        dialog={dialog}
        dialogValue={dialogValue}
        setDialog={setDialog}
        setDialogValue={setDialogValue}
        submitDialog={submitDialog}
        pending={create.isPending || rename.isPending || remove.isPending}
      />
    </section>
  );
}
