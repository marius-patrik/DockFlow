import {
  type MetadataFieldMap,
  normalizeExtendedMetadata,
} from '@dockflow/plugin-music/functions/music-metadata-depth/index';

/** Flat core+extended map of what the database currently holds. */
export function databaseMetadataMap(track: {
  title: string;
  artist: string;
  album: string;
  albumArtist: string;
  composer: string;
  genre: string;
  year: number | null;
  trackNo: number | null;
  discNo: number | null;
  rating: number;
  bpm: number | null;
  musicalKey: string;
  isrc: string | null;
  extendedMetadata: unknown;
}): MetadataFieldMap {
  return {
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
    isrc: track.isrc ?? '',
    ...normalizeExtendedMetadata(track.extendedMetadata),
  };
}
