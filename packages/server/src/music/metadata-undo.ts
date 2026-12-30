import type { musicTracks } from '@dockflow/client/db/schema';
import { normalizeExtendedMetadata } from '@dockflow/plugin-music/functions/music-metadata-depth/index';
import { z } from 'zod';

type TrackRow = typeof musicTracks.$inferSelect;

const coreSchema = z.object({
  title: z.string().max(500),
  artist: z.string().max(500),
  album: z.string().max(500),
  albumArtist: z.string().max(500),
  composer: z.string().max(500),
  genre: z.string().max(200),
  year: z.number().int().nullable(),
  trackNo: z.number().int().nullable(),
  discNo: z.number().int().nullable(),
  rating: z.number().int(),
  bpm: z.number().int().nullable(),
  musicalKey: z.string().max(50),
  isrc: z.string().max(50).nullable(),
});

export const metadataUndoEntrySchema = z.object({
  id: z.number().int(),
  core: coreSchema,
  extendedMetadata: z.record(z.string(), z.unknown()),
  artworkUrl: z.string().max(2000).nullable(),
  location: z.string().max(2000).nullable(),
  sizeBytes: z.number().int().nullable(),
  format: z.string().max(100).nullable(),
  fileMetadata: z.record(z.string(), z.unknown()).nullable(),
});

export type MetadataUndoEntry = z.infer<typeof metadataUndoEntrySchema>;

/** Snapshot everything a metadata/artwork/tag-write mutation can change. */
export function metadataUndoEntry(track: TrackRow): MetadataUndoEntry {
  return {
    id: track.id,
    core: {
      title: track.title,
      artist: track.artist,
      album: track.album,
      albumArtist: track.albumArtist,
      composer: track.composer,
      genre: track.genre,
      year: track.year,
      trackNo: track.trackNo,
      discNo: track.discNo,
      rating: track.rating,
      bpm: track.bpm,
      musicalKey: track.musicalKey,
      isrc: track.isrc,
    },
    extendedMetadata: { ...normalizeExtendedMetadata(track.extendedMetadata) },
    artworkUrl: track.artworkUrl,
    location: track.location,
    sizeBytes: track.sizeBytes,
    format: track.format,
    fileMetadata:
      track.fileMetadata && typeof track.fileMetadata === 'object'
        ? (track.fileMetadata as Record<string, unknown>)
        : null,
  };
}
