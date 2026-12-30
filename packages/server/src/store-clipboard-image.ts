import { blobs } from '@dockflow/client/db/schema';
import { sql } from 'drizzle-orm';
import type { BlobStore } from './blob-store';
import type { requireDb } from './procedure';

/**
 * Store clipboard image bytes in the content-addressed blob store
 * and catalogue them (database.md §9), returning the sha the
 * clipboard row references instead of carrying a data URL. Identical
 * copies dedupe to one object; a catalogue row first created by
 * another path without a content type gains this one, so clipboard
 * reads can always rebuild the data URL. The clipboard reference
 * counts in blob GC (`blob-upload.ts`), so a live copy is never
 * collected.
 */

type Db = ReturnType<typeof requireDb>;

export async function storeClipboardImage(
  db: Db,
  store: BlobStore,
  input: { contentType: string; bytes: Uint8Array },
): Promise<string> {
  const put = await store.put(input.bytes);
  await db
    .insert(blobs)
    .values({
      sha256: put.sha256,
      sizeBytes: put.sizeBytes,
      contentType: input.contentType,
      storageKey: put.storageKey,
    })
    .onConflictDoUpdate({
      target: blobs.sha256,
      set: { contentType: sql`coalesce(${blobs.contentType}, ${input.contentType})` },
    });
  return put.sha256;
}
