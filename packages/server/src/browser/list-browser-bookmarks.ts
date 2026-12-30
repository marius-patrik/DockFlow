import { browserBookmarks } from '@dockflow/client/db/browser-schema';
import { and, desc, eq, gt, lt, or } from 'drizzle-orm';
import type { requireDb } from '../procedure';
import { browserBookmarkKeysetPage } from './browser-bookmark-keyset-page';
import { decodeBrowserBookmarkCursor } from './decode-browser-bookmark-cursor';

/** Default/max bookmarks page size; no page-size setting exists yet. */
export const BROWSER_BOOKMARKS_PAGE_DEFAULT = 200;
export const BROWSER_BOOKMARKS_PAGE_MAX = 500;

/**
 * Browser bookmarks list with keyset pagination on
 * `(sort_order, id)` (database.md §22), backed by
 * `browser_bookmarks_user_idx (user_id, sort_order, id DESC)`
 * (migration 0042 widens it with the trailing id). Directions
 * keep the order the list already had: sort_order ascending
 * (explicit order first), id descending inside one sort_order
 * (newest first, where the old created_at-desc tie-break put
 * it), so the resume predicate is `sort_order > cursor`, or
 * equal sort_order with a smaller id.
 */
export async function listBrowserBookmarks(
  db: ReturnType<typeof requireDb>,
  userId: string,
  input: { cursor?: string | undefined; limit?: number | undefined },
) {
  const limit = Math.min(input.limit ?? BROWSER_BOOKMARKS_PAGE_DEFAULT, BROWSER_BOOKMARKS_PAGE_MAX);
  const cursor = decodeBrowserBookmarkCursor(input.cursor);
  const rows = await db
    .select()
    .from(browserBookmarks)
    .where(
      and(
        eq(browserBookmarks.userId, userId),
        cursor
          ? or(
              gt(browserBookmarks.sortOrder, cursor.sortOrder),
              and(
                eq(browserBookmarks.sortOrder, cursor.sortOrder),
                lt(browserBookmarks.id, cursor.id),
              ),
            )
          : undefined,
      ),
    )
    .orderBy(browserBookmarks.sortOrder, desc(browserBookmarks.id))
    .limit(limit + 1);
  const page = browserBookmarkKeysetPage(rows, limit);
  return {
    items: page.items.map((row) => ({
      ...row,
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
    })),
    nextCursor: page.nextCursor,
  };
}
