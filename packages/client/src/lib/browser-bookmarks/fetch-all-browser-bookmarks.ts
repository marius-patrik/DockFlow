import type { BrowserBookmark } from '@/lib/browser-client';

/**
 * Walk every keyset page of `browser.bookmarks.list`
 * (database.md §22) for callers that need the whole list —
 * bookmark import dedupe compares against all existing URLs,
 * so a first-page-only read would re-import older bookmarks
 * as duplicates. Stops on a null cursor; a repeated cursor
 * (a server bug) also stops the walk instead of looping.
 */
export async function fetchAllBrowserBookmarks(
  fetchPage: (cursor: string | undefined) => Promise<{
    items: BrowserBookmark[];
    nextCursor: string | null;
  }>,
): Promise<BrowserBookmark[]> {
  const all: BrowserBookmark[] = [];
  const seenCursors = new Set<string>();
  let cursor: string | undefined;
  for (;;) {
    const page = await fetchPage(cursor);
    all.push(...page.items);
    if (!page.nextCursor || seenCursors.has(page.nextCursor)) return all;
    seenCursors.add(page.nextCursor);
    cursor = page.nextCursor;
  }
}
