import type { ImportedBookmark } from './parse-browser-bookmarks';

/**
 * Preview split for a bookmark import: which entries are new versus
 * already present (by URL), so the preview counts match what Apply
 * will actually create and Undo only removes created rows.
 */
export function planBookmarkImport(
  entries: readonly ImportedBookmark[],
  existingUrls: ReadonlySet<string>,
): { fresh: ImportedBookmark[]; duplicates: ImportedBookmark[] } {
  const fresh: ImportedBookmark[] = [];
  const duplicates: ImportedBookmark[] = [];
  for (const entry of entries) {
    (existingUrls.has(entry.url) ? duplicates : fresh).push(entry);
  }
  return { fresh, duplicates };
}
