import { ChunkedRows } from '@dockflow/lib/components/ChunkedRows';
import { Button } from '@dockflow/lib/components/ui/button';
import type {
  ExplorerSortOrder,
  FileNestingPattern,
  NestedEntry,
  TreeExpandMode,
} from './explorer-host/explorer-host-types';
import { getExplorerHost } from './explorer-host/get-explorer-host';

/**
 * File-tree row nodes: directory (collapsible, compact-folder chains) and nested-file rows. Split from FileTree.tsx.
 */

import { ChevronRight } from '@dockflow/lib/components/AnimatedIcon';
import { Tip } from '@dockflow/lib/components/Tip';
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from '@dockflow/lib/components/ui/collapsible';
import { Skeleton } from '@dockflow/lib/components/ui/skeleton';
import { ctxAttrs } from '@dockflow/lib/context-target';
import { createIntentPrefetch } from '@dockflow/lib/perf/create-intent-prefetch';
import { useSetting } from '@dockflow/lib/settings';
import { hidesExplorerArrows } from '@dockflow/lib/vscode-format/hides-explorer-arrows';
import { isExcludedPath } from '@dockflow/lib/workbench-options/match-files-exclude';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { cn } from 'cn';
import { Star } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { fileHoverPreviewLines } from '../functions/file-tree/file-hover-preview';
import {
  type FileEntry,
  GIT_DECORATION_COLORS,
  groupNestedEntries,
  nestedContainsPath,
  type TreeDragAndDrop,
  treeGuideStyle,
} from './FileTreeShared';
import { FolderTypeIcon } from './file-icons';

export function DirectoryNode({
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
  showHidden = true,
  hoverPreview = false,
  inlineEditor = null,
  favourites = [],
  fileTags = {},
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
  sortOrder: ExplorerSortOrder;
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
  showHidden?: boolean;
  hoverPreview?: boolean;
  inlineEditor?: {
    renamePath?: string | undefined;
    createParentPath?: string | undefined;
    node: React.ReactNode;
  } | null;
  favourites?: readonly string[];
  fileTags?: Record<string, string[]>;
}) {
  const { i18n } = useTranslation();
  const hideArrows = hidesExplorerArrows(
    useSetting<unknown>('appearance.vscodeIconThemeDocuments'),
  );
  const trpc = getExplorerHost().useExplorerApi();
  const queryClient = useQueryClient();
  // §10 intent prefetch: dwelling on a folder row warms its listing.
  const intentPrefetch = useRef(createIntentPrefetch()).current;
  const [open, setOpen] = useState(false);
  // explorer.autoReveal: expand ancestors of the active file.
  useEffect(() => {
    if (autoRevealPath?.startsWith(`${entry.path}/`)) setOpen(true);
  }, [autoRevealPath, entry.path]);
  // Inline create inside this folder expands it so the editor shows.
  const creatingHere = inlineEditor?.createParentPath === entry.path;
  useEffect(() => {
    if (creatingHere) setOpen(true);
  }, [creatingHere]);
  const children = useQuery({
    ...trpc.files.list.queryOptions({ path: entry.path }),
    // Compact folders must read the chain before the row can render.
    enabled: open || compactFolders,
  });
  const visibleChildren = (children.data?.entries ?? []).filter(
    (child) =>
      (showHidden || !child.name.startsWith('.')) && !isExcludedPath(child.path, excludePatterns),
  );

  // explorer.compactFolders: a lone child folder joins this row's label
  // (a/b/c) and the deepest folder owns the row, its children and drops.
  if (compactFolders && children.data) {
    const only = getExplorerHost().preferences.compactFolderChild(visibleChildren);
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
          showHidden={showHidden}
          hoverPreview={hoverPreview}
          inlineEditor={inlineEditor}
          favourites={favourites}
          fileTags={fileTags}
        />
      );
    }
  }

  const label = labelPrefix ? `${labelPrefix}/${entry.name}` : entry.name;
  const decoration = decorationForPath?.(entry.path);
  const isDropTarget = dragAndDrop.dropTargetPath === entry.path;
  const isInvalidDropTarget = dragAndDrop.invalidDropTargetPath === entry.path;
  const doubleClickExpand = expandMode === 'doubleClick';

  const row =
    inlineEditor?.renamePath === entry.path ? (
      inlineEditor.node
    ) : (
      <Button
        variant="row"
        size="none"
        type="button"
        data-explorer-path={entry.path}
        data-explorer-name={entry.name}
        {...ctxAttrs('folder', { path: entry.path, name: entry.name, label })}
        data-tree-row
        data-drop-indicator={isDropTarget || isInvalidDropTarget || undefined}
        data-drop-validity={isInvalidDropTarget ? 'invalid' : isDropTarget ? 'valid' : undefined}
        data-drag-ghost={dragAndDrop.dragPath === entry.path || undefined}
        data-compact={compact || undefined}
        draggable
        onDragStart={(event) => dragAndDrop.onDragStartEntry(event, entry)}
        onDragOver={(event) => dragAndDrop.onDragOverFolder(event, entry.path)}
        onDragLeave={() => dragAndDrop.onDragLeaveFolder(entry.path)}
        onDrop={(event) => dragAndDrop.onDropOnFolder(event, entry.path)}
        onMouseEnter={() =>
          intentPrefetch.schedule(`folder:${entry.path}`, () =>
            queryClient.prefetchQuery(trpc.files.list.queryOptions({ path: entry.path })),
          )
        }
        onMouseLeave={() => intentPrefetch.cancel(`folder:${entry.path}`)}
        onFocus={() =>
          intentPrefetch.schedule(`folder:${entry.path}`, () =>
            queryClient.prefetchQuery(trpc.files.list.queryOptions({ path: entry.path })),
          )
        }
        onBlur={() => intentPrefetch.cancel(`folder:${entry.path}`)}
        onClick={() => onFocusEntry(entry)}
        onDoubleClick={doubleClickExpand ? () => setOpen((value) => !value) : undefined}
        aria-expanded={open}
        aria-label={label}
        data-compact-folder={labelPrefix ? '' : undefined}
        className={cn(
          'flex w-full min-w-0 items-center text-start hover:bg-accent',
          isDropTarget && 'text-accent-foreground',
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
          {hideArrows ? (
            <span className="block size-3.5 shrink-0" data-explorer-arrow-hidden="" />
          ) : (
            <ChevronRight
              className={cn('size-3.5 shrink-0 transition-transform', open && 'rotate-90')}
            />
          )}
        </span>
        <FolderTypeIcon name={entry.name} open={open} />
        <span
          className={
            horizontalScrolling
              ? 'min-w-0 flex-1 text-start whitespace-nowrap'
              : 'min-w-0 flex-1 truncate text-start'
          }
        >
          {label}
        </span>
        {favourites.includes(entry.path) ? (
          <Star className="ms-auto size-3 shrink-0 fill-current text-warning" />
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
        {decoration ? (
          <span
            className="ms-auto w-3 shrink-0 text-center font-mono text-mini"
            style={{ color: GIT_DECORATION_COLORS[decoration] }}
          >
            {decoration}
          </span>
        ) : null}
      </Button>
    );
  // The hover-preview Tip wraps the collapsible trigger, never the
  // other way round: Tip outside, trigger inside, row as the trigger
  // target — the same composition as the toolbar's menu triggers.
  // Passing the Tip element as the trigger's render target put a
  // wrapper between the trigger and the row, and folder clicks
  // expanded nothing in the sidebar or the Explorer (issue #1829).
  const withHoverPreview = (node: React.ReactNode) =>
    hoverPreview && inlineEditor?.renamePath !== entry.path ? (
      <Tip
        side="right"
        content={
          <span className="grid gap-0.5">
            {fileHoverPreviewLines(
              {
                ...entry,
                gitStatus: decoration,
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
  const createNode = creatingHere ? inlineEditor?.node : null;
  const content = children.isPending ? (
    <Skeleton className="mx-2 my-1 h-4 w-1/2" />
  ) : children.isError ? (
    <p className="px-2 py-1 text-xs text-destructive">{children.error.message}</p>
  ) : visibleChildren.length === 0 && !createNode ? (
    <p
      className="py-1 text-xs text-muted-foreground"
      style={{ paddingLeft: `${depth * treeIndent + 36}px` }}
    >
      empty
    </p>
  ) : (
    <>
      {createNode}
      <ChunkedRows
        rows={groupNestedEntries(
          getExplorerHost().preferences.sortExplorerEntries(
            visibleChildren,
            sortOrder,
            i18n.language,
          ),
          nestingPatterns,
        ).map(({ entry: child, nested }) => renderEntry(child, depth + 1, nested))}
      />
    </>
  );

  if (doubleClickExpand) {
    return (
      <div className="min-w-0">
        {withHoverPreview(row)}
        {open ? content : null}
      </div>
    );
  }
  return (
    <Collapsible open={open} onOpenChange={setOpen} className="min-w-0">
      {withHoverPreview(<CollapsibleTrigger render={row as React.ReactElement} />)}
      <CollapsibleContent className="min-w-0">{content}</CollapsibleContent>
    </Collapsible>
  );
}

/**
 * explorer.fileNesting: a parent file row with collapsible nested
 * children. Clicking the row opens the file and toggles the children;
 * auto-reveal expands a parent hiding the active file.
 */
export function NestedFileNode({
  nested,
  depth,
  renderEntry,
  autoRevealPath,
  defaultOpen,
  initialOpen = false,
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
  defaultOpen?: boolean;
  initialOpen?: boolean;
  children: (open: boolean, toggle: () => void) => React.ReactNode;
}) {
  const [open, setOpen] = useState(initialOpen || (defaultOpen ?? false));
  useEffect(() => {
    if (autoRevealPath && nestedContainsPath(nested, autoRevealPath)) setOpen(true);
  }, [autoRevealPath, nested]);
  return (
    <div className="min-w-0">
      {children(open, () => setOpen((value) => !value))}
      {open ? (
        <ChunkedRows rows={nested.map((node) => renderEntry(node.entry, depth + 1, node.nested))} />
      ) : null}
    </div>
  );
}
