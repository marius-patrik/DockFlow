export const WORKSPACE_ROOT = process.cwd();

export const INTERNAL_ROOT_DIRS = new Set(['data', '.git', '.postgres-data']);

export const rootRealPaths = new Map<string, Promise<string>>();

export interface WorkspacePath {
  /** Absolute filesystem path (not symlink-resolved). */
  abs: string;
  /** Path relative to the project root, POSIX separators, '' for the root. */
  rel: string;
}

export interface AssertWorkspacePathOptions {
  /**
   * Kept for call-site compatibility: internal directories (`data/`,
   * `.git/`, `.postgres-data/`) are always refused now, read and write.
   */
  forbidInternalDirs?: boolean;
  /**
   * The final component is itself a symlink and the operation acts on the
   * link, not its target (delete / rename-away). The parent chain is
   * still fully checked; the link target is not followed.
   */
  allowFinalSymlink?: boolean;
  /** Workspace root the path belongs to (active repo; default Dockflow). */
  root?: string;
}
