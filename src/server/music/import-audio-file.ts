import { createHash } from 'node:crypto';
import { mkdir, rename, stat } from 'node:fs/promises';
import path from 'node:path';
import { musicTracks } from '../../db/schema';
import { metadataFromFilename } from '../../lib/music-metadata';
import { requireDb } from '../procedure';
import { MAX_AUDIO_BYTES, OBJECTS_DIR } from './music-store-constants';
import { probeAudio } from './probe-audio';

export async function importAudioFile(
  userId: string,
  file: string,
  fallback: { title: string; artist?: string; source: string },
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
  const db = requireDb();
  const [row] = await db
    .insert(musicTracks)
    .values({
      userId,
      title: probe?.title ?? fromName.title ?? fallback.title,
      artist: probe?.artist ?? fromName.artist ?? fallback.artist ?? '',
      album: probe?.album ?? fromName.album ?? '',
      durationMs: probe?.durationMs ?? null,
      isrc: probe?.isrc ?? null,
      albumArtist: probe?.albumArtist ?? '',
      composer: probe?.composer ?? '',
      genre: probe?.genre ?? '',
      year: probe?.year ?? null,
      trackNo: probe?.trackNo ?? fromName.trackNo ?? null,
      discNo: probe?.discNo ?? null,
      rating: probe?.rating ?? 0,
      bpm: probe?.bpm ?? null,
      musicalKey: probe?.musicalKey ?? '',
      residency: 'server',
      location: objectPath,
      format: probe?.format ?? ext.slice(1),
      sizeBytes: info.size,
      source: fallback.source,
    })
    .returning({ id: musicTracks.id });
  if (!row) throw new Error('Import failed');
  return row.id;
}
