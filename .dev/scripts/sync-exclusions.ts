import type { Classification } from './branch-hygiene-classify';

/**
 * Branches sync must never push/create/fast-forward: everything
 * classified deletable. Syncing first resurrected merged local-only
 * branches on GitHub (delete-branch-on-merge had already removed
 * them) only to delete them again in the same run — and if the
 * delete half failed, the merged branch stayed back on GitHub.
 */
export function syncExclusions(result: Classification): Set<string> {
  return new Set([...result.deletableMerged, ...result.deletableAncestor]);
}
