/** Verdict for signing out while work is unsaved or unsynced. */
export interface SignOutGuard {
  needsConfirm: boolean;
  unsavedPaths: string[];
  /** Account sync is not settled (syncing/offline/conflict/pending choice). */
  unsynced: boolean;
}

/**
 * Signing out ends the session that owns unsaved buffers and
 * unsynced account state, so dirty files or unsettled sync turn
 * sign-out into a named, confirmable loss instead of a silent one
 * (UX §12 session safety). Paths sort for a stable dialog list.
 * Local mirrors stay in the browser either way; the confirm names
 * what will not have reached the account.
 */
export function signOutGuard(
  dirtyFiles: Record<string, boolean>,
  syncState: 'saved' | 'syncing' | 'offline' | 'conflict' = 'saved',
  pendingConflict = false,
): SignOutGuard {
  const unsavedPaths = Object.keys(dirtyFiles)
    .filter((path) => dirtyFiles[path])
    .sort();
  const unsynced = syncState !== 'saved' || pendingConflict;
  return { needsConfirm: unsavedPaths.length > 0 || unsynced, unsavedPaths, unsynced };
}
