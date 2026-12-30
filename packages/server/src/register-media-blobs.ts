import { and, asc, eq, isNull, sql } from 'drizzle-orm';
import type { Db, MediaRegistrationResult } from './blob-register-media';
import type { BlobStore } from './blob-store';
import { blobs, musicTracks, videoLibraryItems } from './db/schema';
import { mediaContentType } from './media-content-type';

function isMissingFile(error: unknown): boolean {
  return (error as NodeJS.ErrnoException)?.code === 'ENOENT';
}

export async function registerMediaBlobs(
  db: Db,
  store: BlobStore,
  options: { limit?: number; ownerId?: string } = {},
): Promise<MediaRegistrationResult> {
  const limit = options.limit ?? 50;
  if (!Number.isSafeInteger(limit) || limit < 1) {
    throw new Error(`invalid registration limit: ${limit}`);
  }
  const result: MediaRegistrationResult = {
    scanned: 0,
    registered: 0,
    missing: 0,
    byKind: {
      music: { scanned: 0, registered: 0, missing: 0 },
      video: { scanned: 0, registered: 0, missing: 0 },
    },
  };

  const register = async (
    kind: 'music' | 'video',
    sourcePath: string,
    linkRow: (sha256: string) => Promise<boolean>,
  ): Promise<void> => {
    result.scanned += 1;
    result.byKind[kind].scanned += 1;
    let put: Awaited<ReturnType<BlobStore['putFile']>>;
    try {
      put = await store.putFile(sourcePath);
    } catch (error) {
      if (isMissingFile(error)) {
        result.missing += 1;
        result.byKind[kind].missing += 1;
        return;
      }
      throw error;
    }
    await db
      .insert(blobs)
      .values({
        sha256: put.sha256,
        sizeBytes: put.sizeBytes,
        contentType: mediaContentType(sourcePath),
        storageKey: put.storageKey,
      })
      .onConflictDoNothing({ target: blobs.sha256 });
    if (await linkRow(put.sha256)) {
      result.registered += 1;
      result.byKind[kind].registered += 1;
    }
  };

  const music = await db
    .select({ id: musicTracks.id, location: musicTracks.location })
    .from(musicTracks)
    .where(
      and(
        options.ownerId ? eq(musicTracks.userId, options.ownerId) : undefined,
        eq(musicTracks.residency, 'server'),
        sql`${musicTracks.location} is not null`,
        isNull(musicTracks.blobSha),
      ),
    )
    .orderBy(asc(musicTracks.id))
    .limit(limit);
  for (const row of music) {
    if (!row.location) continue;
    const location = row.location;
    await register('music', location, async (sha256) => {
      const updated = await db
        .update(musicTracks)
        .set({ blobSha: sha256 })
        .where(
          and(
            eq(musicTracks.id, row.id),
            eq(musicTracks.location, location),
            isNull(musicTracks.blobSha),
          ),
        )
        .returning({ id: musicTracks.id });
      return updated.length > 0;
    });
  }

  const video = await db
    .select({ id: videoLibraryItems.id, path: videoLibraryItems.path })
    .from(videoLibraryItems)
    .where(
      and(
        options.ownerId ? eq(videoLibraryItems.userId, options.ownerId) : undefined,
        eq(videoLibraryItems.missing, false),
        isNull(videoLibraryItems.blobSha),
      ),
    )
    .orderBy(asc(videoLibraryItems.id))
    .limit(limit);
  for (const row of video) {
    await register('video', row.path, async (sha256) => {
      const updated = await db
        .update(videoLibraryItems)
        .set({ blobSha: sha256 })
        .where(
          and(
            eq(videoLibraryItems.id, row.id),
            eq(videoLibraryItems.path, row.path),
            isNull(videoLibraryItems.blobSha),
          ),
        )
        .returning({ id: videoLibraryItems.id });
      return updated.length > 0;
    });
  }

  return result;
}
