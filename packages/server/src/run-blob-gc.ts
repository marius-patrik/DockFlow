import { and, eq, sql } from 'drizzle-orm';
import { blobGcCandidates } from './blob-gc-candidates';
import { BLOB_GC_GRACE_MS, type BlobStore } from './blob-store';
import type { BlobGcResult, Db } from './blob-upload';
import { lockBlobSha } from './blob-upload-lock-blob-sha';
import {
  blobs,
  clipboardItems,
  docVersions,
  fileVersions,
  mediaDerivatives,
  musicTracks,
  videoLibraryItems,
} from './db/schema';

/**
 * One GC pass: delete zero-reference catalogue rows past the grace
 * period and their store bytes. Bounded per pass so a huge backlog
 * drains over successive maintenance ticks instead of one long job.
 */
export async function runBlobGc(
  db: Db,
  store: BlobStore,
  options: { now?: Date; graceMs?: number; limit?: number } = {},
): Promise<BlobGcResult> {
  const now = options.now ?? new Date();
  const graceMs = options.graceMs ?? BLOB_GC_GRACE_MS;
  const limit = options.limit ?? 500;
  if (!Number.isSafeInteger(limit) || limit < 1) throw new Error(`invalid GC limit: ${limit}`);

  const catalogue = await db
    .select({ sha256: blobs.sha256, createdAt: blobs.createdAt })
    .from(blobs)
    .where(sql`${blobs.createdAt} <= ${new Date(now.getTime() - graceMs)}`)
    .limit(limit * 4);
  const referenced = new Set<string>();
  for (const table of [fileVersions, docVersions, mediaDerivatives] as const) {
    const rows = await db.selectDistinct({ sha256: table.blobSha }).from(table);
    for (const row of rows) referenced.add(row.sha256);
  }
  const clipboardRows = await db
    .selectDistinct({ sha256: clipboardItems.imageBlobSha })
    .from(clipboardItems)
    .where(sql`${clipboardItems.imageBlobSha} is not null`);
  for (const row of clipboardRows) if (row.sha256) referenced.add(row.sha256);
  for (const table of [musicTracks, videoLibraryItems] as const) {
    const rows = await db
      .selectDistinct({ sha256: table.blobSha })
      .from(table)
      .where(sql`${table.blobSha} is not null`);
    for (const row of rows) if (row.sha256) referenced.add(row.sha256);
  }
  const candidates = blobGcCandidates({
    catalogue,
    referencedShas: referenced,
    now,
    graceMs,
  }).slice(0, limit);

  let deletedRows = 0;
  let deletedBytes = 0;
  let keptReferenced = 0;
  for (const sha256 of candidates) {
    const deleted = await db.transaction(async (tx) => {
      await lockBlobSha(tx, sha256);
      const rows = await tx
        .delete(blobs)
        .where(
          and(
            eq(blobs.sha256, sha256),
            sql`not exists (select 1 from ${fileVersions} where ${fileVersions.blobSha} = ${sha256})`,
            sql`not exists (select 1 from ${docVersions} where ${docVersions.blobSha} = ${sha256})`,
            sql`not exists (select 1 from ${mediaDerivatives} where ${mediaDerivatives.blobSha} = ${sha256})`,
            sql`not exists (select 1 from ${musicTracks} where ${musicTracks.blobSha} = ${sha256})`,
            sql`not exists (select 1 from ${videoLibraryItems} where ${videoLibraryItems.blobSha} = ${sha256})`,
            sql`not exists (select 1 from ${clipboardItems} where ${clipboardItems.imageBlobSha} = ${sha256})`,
          ),
        )
        .returning({ sha256: blobs.sha256 });
      return rows.length > 0;
    });
    if (!deleted) {
      keptReferenced += 1;
      continue;
    }
    deletedRows += 1;
    if (await store.delete(sha256)) deletedBytes += 1;
  }
  return { candidates: candidates.length, deletedRows, deletedBytes, keptReferenced };
}
