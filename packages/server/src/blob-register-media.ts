import path from 'node:path';
import { blobs, musicTracks, videoLibraryItems } from '@dockflow/client/db/schema';
import { and, asc, eq, isNull, sql } from 'drizzle-orm';
import type { LocalBlobStore } from './blob-store';
import type { requireDb } from './procedure';

/**
 * Register existing music/video bytes in the blob catalogue (DB-8,
 * issue #323, database-contracts §10): server-resident music objects
 * and video library files get a `blobs` row plus a `blob_sha`
 * reference on their media row, with the bytes re-homed into the
 * content-addressed store by hardlink (no second copy). This is the
 * expand step — `music_tracks.location` / `video_library_items.path`
 * stay the read paths until the contract step, so registration never
 * moves or deletes the source file.
 *
 * Bounded per pass and idempotent: only rows with `blob_sha IS NULL`
 * are scanned, the reference write is guarded on the row still
 * pointing at the same path, and a missing source file is counted and
 * skipped (the library health surfaces own missing-file repair), never
 * a failed pass. Runs from db-maintenance before blob GC, and GC
 * counts these references so registered media is never collected.
 */

type Db = ReturnType<typeof requireDb>;

const CONTENT_TYPES: Record<string, string> = {
  '.mp3': 'audio/mpeg',
  '.m4a': 'audio/mp4',
  '.aac': 'audio/aac',
  '.flac': 'audio/flac',
  '.ogg': 'audio/ogg',
  '.opus': 'audio/opus',
  '.wav': 'audio/wav',
  '.webm': 'video/webm',
  '.aiff': 'audio/aiff',
  '.aif': 'audio/aiff',
  '.mp4': 'video/mp4',
  '.mkv': 'video/x-matroska',
  '.mov': 'video/quicktime',
  '.avi': 'video/x-msvideo',
  '.m4v': 'video/mp4',
};

/** Content type for a media path by extension; null when unknown. */
export function mediaContentType(filePath: string): string | null {
  return CONTENT_TYPES[path.extname(filePath).toLowerCase()] ?? null;
}

export interface MediaRegistrationResult {
  scanned: number;
  registered: number;
  missing: number;
  byKind: Record<'music' | 'video', { scanned: number; registered: number; missing: number }>;
}

function isMissingFile(error: unknown): boolean {
  return (error as NodeJS.ErrnoException)?.code === 'ENOENT';
}

export async function registerMediaBlobs(
  db: Db,
  store: LocalBlobStore,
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
    let put: Awaited<ReturnType<LocalBlobStore['putFile']>>;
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
