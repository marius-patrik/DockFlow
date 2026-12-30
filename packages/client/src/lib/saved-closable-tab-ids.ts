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
