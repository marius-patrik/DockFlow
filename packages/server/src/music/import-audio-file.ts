import { createHash } from 'node:crypto';
import { mkdir, rename, stat } from 'node:fs/promises';
import path from 'node:path';
import { blobs, type MusicTrackSource, musicTracks } from '../db/schema';
import { metadataFromFilename } from '@dockflow/client/lib/metadata-from-filename';
import {
  normalizeExtendedMetadata,
  normalizeGenre,
  splitArtists,
} from '@dockflow/plugin-music/functions/music-metadata-depth/index';
import { eq } from 'drizzle-orm';
import { LocalBlobStore } from '../blob-store';
import { mediaContentType } from '../media-content-type';
import { requireDb } from '../require-db';
import { extractEmbeddedArtwork } from './extract-embedded-artwork';
import { fileMetadataSnapshot } from './file-metadata-snapshot';
import { MAX_AUDIO_BYTES, OBJECTS_DIR } from './music-store-constants';
import { probeAudio } from './probe-audio';
import { storeArtworkBytes } from './store-artwork-bytes';
import { resolveBlobStore } from '../s3-blob-store';
import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';

export interface ImportAudioFallback {
  title: string;
  artist?: string;
  source: MusicTrackSource;
  /** Folder artwork beside the source file (local path, already fetched). */
  artworkPath?: string | undefined;
  /** Artist image beside the source file (local path, already fetched). */
  artistImagePath?: string | undefined;
}

async function storeImageFile(file: string | undefined) {
  if (!file) return null;
  const bytes = await Bun.file(file)
    .arrayBuffer()
    .catch((error: unknown) => {
      ignoreCaughtError(
        'store image file in import audio file',
        error,
        'unreadable media is an expected probe outcome',
      );
      return null;
    });
  if (!bytes) return null;
  return storeArtworkBytes(new Uint8Array(bytes)).catch((error: unknown) => {
    ignoreCaughtError(
      'store image file in import audio file',
      error,
      'unreadable media is an expected probe outcome',
    );
    return null;
  });
}

export async function importAudioFile(
  userId: string,
  file: string,
  fallback: ImportAudioFallback,
): Promise<number> {
  const info = await stat(file);
  if (info.size > MAX_AUDIO_BYTES) throw new Error('Audio file exceeds 200 MB cap');
  const bytes = await Bun.file(file).arrayBuffer();
  const hash = createHash('sha256').update(new Uint8Array(bytes)).digest('hex');
  const ext = path.extname(file).toLowerCase() || '.mp3';
  await mkdir(OBJECTS_DIR, { recursive: true });
  const objectPath = path.join(OBJECTS_DIR, `${hash}${ext}`);
  if (!(await Bun.file(objectPath).exists())) await rename(file, objectPath);
  const probe = await probeAudio(objectPath);
  const fromName = metadataFromFilename(path.basename(file));
  const artist = probe?.artist ?? fromName.artist ?? fallback.artist ?? '';
  const genre = probe?.genre ?? '';

  // Slice 29: embedded front cover + booklet images first, folder
  // artwork as fallback, artist image beside the files.
  const pictures = probe?.pictures ?? [];
  const frontIndex = pictures.findIndex((picture) => /front|cover/i.test(picture.description));
  const orderedPictures =
    frontIndex > 0
      ? [pictures[frontIndex], ...pictures.filter((_, index) => index !== frontIndex)]
      : pictures;
  const extracted = [];
  for (const picture of orderedPictures.slice(0, 9)) {
    if (!picture) continue;
    const stored = await extractEmbeddedArtwork(objectPath, picture.index);
    if (stored) extracted.push(stored);
  }
  const folderArtwork = extracted.length ? null : await storeImageFile(fallback.artworkPath);
  const artistImage = await storeImageFile(fallback.artistImagePath);
  const artwork = extracted[0] ?? folderArtwork;
  const extended = normalizeExtendedMetadata({
    ...(probe?.extended ?? {}),
    artists: probe?.extended.artists.length ? probe.extended.artists : splitArtists(artist),
    genrePath: probe?.extended.genrePath.length
      ? probe.extended.genrePath
      : normalizeGenre(genre).path,
    artworkSource: extracted.length ? 'embedded' : folderArtwork ? 'folder' : '',
    artworkObject: artwork?.object ?? '',
    artistImageObject: artistImage?.object ?? '',
    bookletObjects: extracted.slice(1).map((entry) => entry.object),
  });

  const db = requireDb();
  // Register the bytes in the blob catalogue (#323): hardlink into the
  // content-addressed store, catalogue row first so the track's
  // blob_sha FK resolves. location stays the read path (expand step).
  const put = await resolveBlobStore().putFile(objectPath);
  await db
    .insert(blobs)
    .values({
      sha256: put.sha256,
      sizeBytes: put.sizeBytes,
      contentType: mediaContentType(objectPath),
      storageKey: put.storageKey,
    })
    .onConflictDoNothing({ target: blobs.sha256 });
  const [row] = await db
    .insert(musicTracks)
    .values({
      userId,
      title: probe?.title ?? fromName.title ?? fallback.title,
      artist,
      album: probe?.album ?? fromName.album ?? '',
      durationMs: probe?.durationMs ?? null,
      isrc: probe?.isrc ?? null,
      albumArtist: probe?.albumArtist ?? '',
      composer: probe?.composer ?? '',
      genre,
      year: probe?.year ?? null,
      trackNo: probe?.trackNo ?? fromName.trackNo ?? null,
      discNo: probe?.discNo ?? null,
      rating: probe?.rating ?? 0,
      bpm: probe?.bpm ?? null,
      musicalKey: probe?.musicalKey ?? '',
      extendedMetadata: extended,
      fileMetadata: probe ? fileMetadataSnapshot(probe) : null,
      residency: 'server',
      location: objectPath,
      blobSha: put.sha256,
      format: probe?.format ?? ext.slice(1),
      sizeBytes: info.size,
      source: fallback.source,
    })
    .returning({ id: musicTracks.id });
  if (!row) throw new Error('Import failed');
  if (artwork) {
    await db
      .update(musicTracks)
      .set({ artworkUrl: `/api/music/artwork/${row.id}` })
      .where(eq(musicTracks.id, row.id));
  }
  return row.id;
}
