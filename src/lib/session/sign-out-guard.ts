/** Verdict for signing out while editor buffers hold unsaved work. */
export interface SignOutGuard {
  needsConfirm: boolean;
  unsavedPaths: string[];
}

/**
 * Signing out ends the session that owns unsaved buffers, so any dirty
 * file turns sign-out into a named, confirmable loss instead of a silent
 * one (UX §12 session safety). Paths sort for a stable dialog list.
 */
export function signOutGuard(dirtyFiles: Record<string, boolean>): SignOutGuard {
  const unsavedPaths = Object.keys(dirtyFiles)
    .filter((path) => dirtyFiles[path])
    .sort();
  return { needsConfirm: unsavedPaths.length > 0, unsavedPaths };
}
