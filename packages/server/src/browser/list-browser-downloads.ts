import { browserDownloads } from '@dockflow/client/db/browser-schema';
import { and, desc, eq, lt, or } from 'drizzle-orm';
import type { requireDb } from '../procedure';
import { browserKeysetPage } from './browser-keyset-page';
import { decodeBrowserKeysetCursor } from './decode-browser-keyset-cursor';

/** Default/max downloads page size; no page-size setting exists yet. */
export const BROWSER_DOWNLOADS_PAGE_DEFAULT = 200;
export const BROWSER_DOWNLOADS_PAGE_MAX = 500;

/**
 * Browser downloads list with keyset pagination on
 * `(created_at, id)` desc (database.md §22), backed by
 * `browser_downloads_user_idx (user_id, created_at, id)`
 * (migration 0047 adds the trailing id).
 */
export async function listBrowserDownloads(
  db: ReturnType<typeof requireDb>,
  userId: string,
  input: { cursor?: string | undefined; limit?: number | undefined },
) {
  const limit = Math.min(input.limit ?? BROWSER_DOWNLOADS_PAGE_DEFAULT, BROWSER_DOWNLOADS_PAGE_MAX);
  const cursor = decodeBrowserKeysetCursor(input.cursor);
  const rows = await db
    .select()
    .from(browserDownloads)
    .where(
      and(
        eq(browserDownloads.userId, userId),
        cursor
          ? or(
              lt(browserDownloads.createdAt, cursor.sortKey),
              and(
                eq(browserDownloads.createdAt, cursor.sortKey),
                lt(browserDownloads.id, cursor.id),
              ),
            )
          : undefined,
      ),
    )
    .orderBy(desc(browserDownloads.createdAt), desc(browserDownloads.id))
    .limit(limit + 1);
  const page = browserKeysetPage(rows, limit, (row) => row.createdAt);
  return {
    items: page.items.map((row) => ({
      ...row,
      createdAt: row.createdAt.toISOString(),
      completedAt: row.completedAt?.toISOString() ?? null,
    })),
    nextCursor: page.nextCursor,
  };
}
