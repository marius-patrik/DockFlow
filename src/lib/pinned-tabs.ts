/**
 * Pinned editor tabs + recently-closed reopen — general customisation,
 * any profile. Pinning itself is Dockview's PinnedTabs module (pinned
 * tabs render first in their group, resist reorder across the pin
 * boundary, and the flag serialises with the layout); this module is
 * the pure bookkeeping around it: which tabs bulk-close operations
 * must spare, and the recently-closed stack Ctrl+Shift+T pops.
 */

/** Panel ids a bulk close (close others / close to the right) closes:
 * everything in `ids` except the kept tab and pinned tabs. */
export function closableTabIds(
  ids: readonly string[],
  pinnedIds: ReadonlySet<string>,
  keepId: string,
): string[] {
  return ids.filter((id) => id !== keepId && !pinnedIds.has(id));
}

/** Panel ids "Close saved" closes: clean editor tabs only. Dirty
 * editors, pinned tabs and non-editor panels are spared, so nothing
 * unsaved is ever lost and no confirm dialog is needed. A clean
 * preview tab closes like any other clean editor. */
export function savedClosableTabIds(
  ids: readonly string[],
  pinnedIds: ReadonlySet<string>,
  dirtyPaths: ReadonlySet<string>,
): string[] {
  return ids.filter((id) => {
    if (pinnedIds.has(id) || !id.startsWith('editor:')) return false;
    return !dirtyPaths.has(id.slice('editor:'.length));
  });
}

export const CLOSED_FILES_CAP = 20;

/** Push a closed editor path onto the recently-closed stack (most
 * recent first, deduped, capped). */
export function pushClosedFile(
  stack: readonly string[],
  path: string,
  cap: number = CLOSED_FILES_CAP,
): string[] {
  return [path, ...stack.filter((entry) => entry !== path)].slice(0, cap);
}

/** Pop the most recently closed path that is not already open.
 * Returns the path to reopen (null when the stack has none) and the
 * remaining stack with skipped already-open entries dropped. */
export function popClosedFile(
  stack: readonly string[],
  openPaths: ReadonlySet<string>,
): { path: string | null; rest: string[] } {
  const index = stack.findIndex((entry) => !openPaths.has(entry));
  if (index === -1) return { path: null, rest: [] };
  return { path: stack[index] ?? null, rest: stack.slice(index + 1) };
}
