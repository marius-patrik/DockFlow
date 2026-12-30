import { blobs, clipboardItems } from '@dockflow/client/db/schema';
import { and, desc, eq, ilike, lt, or } from 'drizzle-orm';
import { clipboardKeysetPage } from './clipboard-keyset-page';
import { decodeClipboardCursor } from './decode-clipboard-cursor';
import type { requireDb } from './procedure';
import { serializeClipboardItem } from './serialize-clipboard-item';

/** Default/max clipboard page size; the sync client walks pages. */
export const CLIPBOARD_PAGE_DEFAULT = 200;
export const CLIPBOARD_PAGE_MAX = 500;
/**
 * Per-page payload bound: 500 rows x ~2 MB payloads would
 * otherwise be a ~1 GB JSON response. Rows are
 * pinned-first/newest-first, so a byte-cut page defers the
 * oldest unpinned payloads to the next cursor page instead of
 * dropping them.
 */
export const CLIPBOARD_PAGE_MAX_BYTES = 8 * 1024 * 1024;

/**
 * Clipboard history list with keyset pagination on
 * `(pinned, updated_at, id)` (database.md §22), backed by
 * `clipboard_items_user_idx (user_id, pinned DESC,
 * updated_at DESC, id DESC)` (migration 0043 widens it).
 * Directions keep the order the list already had: pinned
 * first, updated_at descending (re-copy bumps it), id
 * descending inside one timestamp. Resume is strictly after
 * the cursor tuple: a pinned cursor continues into the
 * remaining pinned rows then all unpinned rows; an unpinned
 * cursor stays inside unpinned rows.
 */
export async function listClipboardItems(
  db: ReturnType<typeof requireDb>,
  userId: string,
  input: {
    cursor?: string | undefined;
    limit?: number | undefined;
    query?: string | undefined;
    /** Test seam for the byte bound; the router never sets it. */
    maxBytes?: number | undefined;
  },
) {
  const limit = Math.min(input.limit ?? CLIPBOARD_PAGE_DEFAULT, CLIPBOARD_PAGE_MAX);
  const cursor = decodeClipboardCursor(input.cursor);
  const afterTuple = cursor
    ? or(
        lt(clipboardItems.updatedAt, new Date(cursor.updatedAt)),
        and(
          eq(clipboardItems.updatedAt, new Date(cursor.updatedAt)),
          lt(clipboardItems.id, cursor.id),
        ),
      )
    : undefined;
  const rows = await db
    .select({
      item: clipboardItems,
      imageContentType: blobs.contentType,
      imageSizeBytes: blobs.sizeBytes,
    })
    .from(clipboardItems)
    .leftJoin(blobs, eq(blobs.sha256, clipboardItems.imageBlobSha))
    .where(
      and(
        eq(clipboardItems.userId, userId),
        input.query
          ? or(
              ilike(clipboardItems.preview, `%${input.query}%`),
              ilike(clipboardItems.text, `%${input.query}%`),
            )
          : undefined,
        cursor
          ? cursor.pinned
            ? or(eq(clipboardItems.pinned, false), and(eq(clipboardItems.pinned, true), afterTuple))
            : and(eq(clipboardItems.pinned, false), afterTuple)
          : undefined,
      ),
    )
    .orderBy(desc(clipboardItems.pinned), desc(clipboardItems.updatedAt), desc(clipboardItems.id))
    .limit(limit + 1);
  const page = clipboardKeysetPage(
    rows.map(({ item, imageContentType, imageSizeBytes }) => {
      // Blob images travel as base64 data URLs on the wire.
      const imageBytes =
        item.imageDataUrl?.length ??
        (imageSizeBytes ? Math.ceil((imageSizeBytes * 4) / 3) + 32 : 0);
      return {
        ...item,
        imageContentType,
        imageSizeBytes,
        sizeBytes: (item.text?.length ?? 0) + (item.html?.length ?? 0) + imageBytes,
      };
    }),
    limit,
    input.maxBytes ?? CLIPBOARD_PAGE_MAX_BYTES,
  );
  return {
    items: await Promise.all(page.items.map(serializeClipboardItem)),
    nextCursor: page.nextCursor,
  };
}
