/**
 * Shared file-tree types and helpers (entries, dialog state, drag-and-drop wiring, nesting). Split from FileTree.tsx.
 */

import type { FileNestingPattern, NestedEntry } from './explorer-host/explorer-host-types';
import { getExplorerHost } from './explorer-host/get-explorer-host';

/** Git decoration letter → dedicated theme var (§29 batch 3). */
export const GIT_DECORATION_COLORS: Record<string, string> = {
  M: 'var(--git-decoration-modified-foreground)',
  R: 'var(--git-decoration-modified-foreground)',
  T: 'var(--git-decoration-modified-foreground)',
  A: 'var(--git-decoration-added-foreground)',
  D: 'var(--git-decoration-deleted-foreground)',
  U: 'var(--git-decoration-untracked-foreground)',
  C: 'var(--git-decoration-conflicting-foreground)',
  '!': 'var(--git-decoration-ignored-foreground)',
};

export interface FileTreeActions {
  newFile: () => void;
  newFolder: () => void;
  refresh: () => void;
}

export const fileTreeActionsState: { current: FileTreeActions | null } = { current: null };

/** Actions of the mounted full Files tree, for toolbar contributions. */
export function getFileTreeActions() {
  return fileTreeActionsState.current;
}
export function setFileTreeActions(actions: FileTreeActions | null) {
  fileTreeActionsState.current = actions;
}

export interface FileEntry {
  name: string;
  path: string;
  type: 'file' | 'directory';
  symlink?: boolean;
  size: number;
  modifiedAt: string;
}

export type DialogState =
  | { kind: 'create-file' | 'create-folder'; parentPath: string }
  | { kind: 'rename' | 'delete' | 'tags'; entry: FileEntry }
  | { kind: 'move'; from: string; to: string }
  | null;

/** Drag-and-drop move wiring shared by every tree row. */
export interface TreeDragAndDrop {
  dropTargetPath: string | null;
  /** Folder hovered during a drag that cannot accept the entry (UX §9
   * invalid-target highlight, distinct from the valid indicator). */
  invalidDropTargetPath: string | null;
  /** Path currently being dragged; its row renders as the lifted ghost. */
  dragPath: string | null;
  onDragStartEntry: (event: React.DragEvent, entry: FileEntry) => void;
  onDragOverFolder: (event: React.DragEvent, path: string) => void;
  onDragLeaveFolder: (path: string) => void;
  onDropOnFolder: (event: React.DragEvent, path: string) => void;
}

export function parentOf(path: string): string {
  const index = path.lastIndexOf('/');
  return index === -1 ? '' : path.slice(0, index);
}

export function joinPath(parent: string, name: string): string {
  return parent ? `${parent}/${name}` : name;
}

/** Indent-guide background for a tree row; colour/width/offset are
 * --tree-guide-* theme vars, visibility is the workbench setting. */
export function treeGuideStyle(
  depth: number,
  treeIndent: number,
  guides: 'none' | 'always' | 'onHover',
): React.CSSProperties {
  // --tree-depth sizes the tree-row ::before guide layer in
  // index.css; set it even when guides are off so the layer geometry
  // stays truthful for profile guide colours.
  if (guides === 'none' || depth === 0) {
    return { '--tree-depth': depth } as React.CSSProperties;
  }
  return {
    '--tree-depth': depth,
    backgroundImage: `repeating-linear-gradient(to right, transparent 0, transparent calc(${treeIndent}px - var(--tree-guide-width)), var(--tree-guide-color) calc(${treeIndent}px - var(--tree-guide-width)), var(--tree-guide-color) ${treeIndent}px)`,
    backgroundSize: `${depth * treeIndent}px 100%`,
    backgroundRepeat: 'no-repeat',
    backgroundPosition: 'var(--tree-guide-offset) 0',
  } as React.CSSProperties;
}

/** Group sorted siblings under nesting parents when file nesting is on. */
export function groupNestedEntries(
  entries: FileEntry[],
  nestingPatterns: readonly FileNestingPattern[] | null,
): NestedEntry<FileEntry>[] {
  return nestingPatterns
    ? getExplorerHost().preferences.nestFileEntries(entries, nestingPatterns)
    : entries.map((entry) => ({ entry, nested: [] }));
}

export function nestedContainsPath(nested: NestedEntry<FileEntry>[], path: string): boolean {
  return nested.some((node) => node.entry.path === path || nestedContainsPath(node.nested, path));
}
