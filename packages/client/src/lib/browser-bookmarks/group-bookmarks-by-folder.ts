export interface BookmarkFolderGroup<T> {
  folder: string;
  bookmarks: T[];
}

/**
 * Group bookmarks for the bookmarks bar: unfiled bookmarks first (empty
 * folder), then named folders alphabetically, order inside a folder
 * preserved from the account list.
 */
export function groupBookmarksByFolder<T extends { folder: string }>(
  bookmarks: readonly T[],
): BookmarkFolderGroup<T>[] {
  const groups = new Map<string, T[]>();
  for (const bookmark of bookmarks) {
    const folder = bookmark.folder.trim();
    const group = groups.get(folder);
    if (group) group.push(bookmark);
    else groups.set(folder, [bookmark]);
  }
  return [...groups.entries()]
    .sort(([a], [b]) => (a === '' ? -1 : b === '' ? 1 : a.localeCompare(b)))
    .map(([folder, entries]) => ({ folder, bookmarks: entries }));
}
