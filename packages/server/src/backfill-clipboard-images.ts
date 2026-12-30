import { clipboardItems } from '@dockflow/client/db/schema';
import { and, asc, eq, isNotNull, isNull } from 'drizzle-orm';
import type { BlobStore } from './blob-store';
import { parseClipboardImageDataUrl } from './parse-clipboard-image-data-url';
import type { requireDb } from './procedure';
import { storeClipboardImage } from './store-clipboard-image';

/**
 * Move legacy clipboard image data URLs out of Postgres into blob
 * storage (database.md §9), bounded per maintenance tick and
 * idempotent: only rows still carrying `image_data_url` without a
 * blob reference are scanned, and the row update is guarded on that
 * same state so a concurrent re-copy wins. A value that does not
 * parse as a canonical image data URL is counted and left untouched
 * — the user's copy is never destroyed by a migration pass.
 */

type Db = ReturnType<typeof requireDb>;

export async function backfillClipboardImages(
  db: Db,
  store: BlobStore,
  options: { limit?: number } = {},
): Promise<{ scanned: number; moved: number; skipped: number }> {
  const limit = options.limit ?? 200;
  const rows = await db
    .select({ id: clipboardItems.id, imageDataUrl: clipboardItems.imageDataUrl })
    .from(clipboardItems)
    .where(and(isNotNull(clipboardItems.imageDataUrl), isNull(clipboardItems.imageBlobSha)))
    .orderBy(asc(clipboardItems.id))
    .limit(limit);
  let moved = 0;
  let skipped = 0;
  for (const row of rows) {
    const parsed = row.imageDataUrl ? parseClipboardImageDataUrl(row.imageDataUrl) : null;
    if (!parsed) {
      skipped += 1;
      continue;
    }
    const sha256 = await storeClipboardImage(db, store, parsed);
    const updated = await db
      .update(clipboardItems)
      .set({ imageBlobSha: sha256, imageDataUrl: null })
      .where(
        and(
          eq(clipboardItems.id, row.id),
          eq(clipboardItems.imageDataUrl, row.imageDataUrl as string),
          isNull(clipboardItems.imageBlobSha),
        ),
      )
      .returning({ id: clipboardItems.id });
    if (updated.length > 0) moved += 1;
  }
  return { scanned: rows.length, moved, skipped };
}
