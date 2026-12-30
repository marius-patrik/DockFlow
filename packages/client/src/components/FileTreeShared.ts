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
