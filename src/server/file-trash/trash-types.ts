/**
 * File trash (UX §12): deletes and git discards move/snapshot the
 * payload into an app-owned trash store instead of destroying it, so
 * every destructive file mutation is undoable until retention expiry.
 * Type-only file; behaviour lives in the sibling one-function files.
 */
export type TrashOrigin = 'delete' | 'git-discard';
export type TrashKind = 'file' | 'directory' | 'symlink';

export interface TrashEntryMeta {
  id: string;
  /** Workspace-relative POSIX path the payload restores to. */
  originalPath: string;
  /** Absolute repo root the originalPath is relative to. */
  repoRoot: string;
  deletedAt: string;
  origin: TrashOrigin;
  kind: TrashKind;
}
