import { ChunkedRows } from '@/components/ChunkedRows';
import { Button } from '@/components/ui/button';
/**
 * File-tree row nodes: directory (collapsible, compact-folder chains) and nested-file rows. Split from FileTree.tsx.
 */

import { useQuery, useQueryClient } from '@tanstack/react-query';
import { cn } from 'cn';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ChevronRight } from '@/components/AnimatedIcon';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import { Skeleton } from '@/components/ui/skeleton';
import { ctxAttrs } from '@/lib/context-target';
import { FolderTypeIcon } from '@/lib/file-icons';
import { createIntentPrefetch } from '@/lib/perf/create-intent-prefetch';
import { useTRPC } from '@/lib/trpc';
import { compactFolderChild } from '@/lib/workbench-options/compact-folder-chain';
import { isExcludedPath } from '@/lib/workbench-options/match-files-exclude';
import type { NestedEntry } from '@/lib/workbench-options/nest-file-entries';
import type { FileNestingPattern } from '@/lib/workbench-options/parse-file-nesting-patterns';
import type { TreeExpandMode } from '@/lib/workbench-options/resolve-tree-expand-mode';
import {
  type resolveExplorerSortOrder,
  sortExplorerEntries,
} from '@/lib/workbench-options/sort-explorer-entries';
import {
  type FileEntry,
  GIT_DECORATION_COLORS,
  groupNestedEntries,
  nestedContainsPath,
  type TreeDragAndDrop,
  treeGuideStyle,
} from './FileTreeShared';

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
  const { i18n } = useTranslation();
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  // §10 intent prefetch: dwelling on a folder row warms its listing.
  const intentPrefetch = useRef(createIntentPrefetch()).current;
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
    <Button
      variant="row"
      size="sm"
      type="button"
      data-explorer-path={entry.path}
      data-explorer-name={entry.name}
      {...ctxAttrs('folder', { path: entry.path, name: entry.name, label })}
      data-tree-row
      data-drop-indicator={isDropTarget || undefined}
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
        'flex w-full min-w-0 items-center text-left hover:bg-accent',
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
          role="img"
          className="ml-auto shrink-0 text-mini text-muted-foreground"
          aria-label="Symbolic link"
        >
          ↗
        </span>
      ) : null}
      {decoration ? (
        <span
          className="ml-auto w-3 shrink-0 text-center font-mono text-mini"
          style={{ color: GIT_DECORATION_COLORS[decoration] }}
        >
          {decoration}
        </span>
      ) : null}
    </Button>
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
    <ChunkedRows
      rows={groupNestedEntries(
        sortExplorerEntries(visibleChildren, sortOrder, i18n.language),
        nestingPatterns,
      ).map(({ entry: child, nested }) => renderEntry(child, depth + 1, nested))}
    />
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
