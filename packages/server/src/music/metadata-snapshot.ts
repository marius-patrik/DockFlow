import {
  type MetadataFieldMap,
  normalizeExtendedMetadata,
} from '@dockflow/plugin-music/functions/music-metadata-depth/index';
import type { probeAudio } from './probe-audio';

type ProbeResult = NonNullable<Awaited<ReturnType<typeof probeAudio>>>;

/** Flat core+extended map of what the file tags say. */
export function fileMetadataSnapshot(probe: ProbeResult): MetadataFieldMap {
  return {
    title: probe.title ?? '',
    artist: probe.artist ?? '',
    album: probe.album ?? '',
    albumArtist: probe.albumArtist,
    composer: probe.composer,
    genre: probe.genre,
    year: probe.year,
    trackNo: probe.trackNo,
    discNo: probe.discNo,
    rating: probe.rating,
    bpm: probe.bpm,
    musicalKey: probe.musicalKey,
    isrc: probe.isrc ?? '',
    ...probe.extended,
  };
}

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
