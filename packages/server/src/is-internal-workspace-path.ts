import { INTERNAL_ROOT_DIRS, WORKSPACE_ROOT } from './workspace-path';

/**
 * Internal root directories for a workspace root. `data/` and
 * `.postgres-data/` are Dockflow app internals only in the Dockflow
 * root; in another repo (active-repo switching, .agents/requirements/
 * repo-selector.md) they are ordinary project folders. `.git/` is
 * internal everywhere (config can embed credentialed remote URLs).
 */
function internalRootDirs(root: string): Set<string> {
  return root === WORKSPACE_ROOT ? INTERNAL_ROOT_DIRS : new Set(['.git']);
}

/** True when a root-relative POSIX path is inside an internal directory. */
export function isInternalWorkspacePath(
  relativePath: string,
  root: string = WORKSPACE_ROOT,
): boolean {
  const first = relativePath.split('/')[0];
  return first !== undefined && internalRootDirs(root).has(first);
}
