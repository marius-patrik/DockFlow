import { browserHistory } from '@dockflow/client/db/browser-schema';
import { and, desc, eq, ilike, lt, or } from 'drizzle-orm';
import type { requireDb } from '../procedure';
import { browserKeysetPage } from './browser-keyset-page';
import { decodeBrowserKeysetCursor } from './decode-browser-keyset-cursor';

/** Default/max history page size; no page-size setting exists yet. */
export const BROWSER_HISTORY_PAGE_DEFAULT = 100;
export const BROWSER_HISTORY_PAGE_MAX = 500;

/**
 * Browser history list with keyset pagination on
 * `(last_visited_at, id)` desc (database.md §22), backed by
 * `browser_history_user_idx (user_id, last_visited_at, id)`.
 * The optional search query narrows in SQL before paging, so a
 * cursor always resumes inside the same filtered ordering.
 */
export async function listBrowserHistory(
  db: ReturnType<typeof requireDb>,
  userId: string,
  input: { query?: string | undefined; cursor?: string | undefined; limit?: number | undefined },
) {
  const limit = Math.min(input.limit ?? BROWSER_HISTORY_PAGE_DEFAULT, BROWSER_HISTORY_PAGE_MAX);
  const cursor = decodeBrowserKeysetCursor(input.cursor);
  const query = input.query?.trim();
  const rows = await db
    .select()
    .from(browserHistory)
    .where(
      and(
        eq(browserHistory.userId, userId),
        query
          ? or(ilike(browserHistory.url, `%${query}%`), ilike(browserHistory.title, `%${query}%`))
          : undefined,
        cursor
          ? or(
              lt(browserHistory.lastVisitedAt, cursor.sortKey),
              and(
                eq(browserHistory.lastVisitedAt, cursor.sortKey),
                lt(browserHistory.id, cursor.id),
              ),
            )
          : undefined,
      ),
    )
    .orderBy(desc(browserHistory.lastVisitedAt), desc(browserHistory.id))
    .limit(limit + 1);
  const page = browserKeysetPage(rows, limit, (row) => row.lastVisitedAt);
  return {
    items: page.items.map((row) => ({
      ...row,
      lastVisitedAt: row.lastVisitedAt.toISOString(),
      createdAt: row.createdAt.toISOString(),
    })),
    nextCursor: page.nextCursor,
  };
}
