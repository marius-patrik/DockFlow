import type { MetadataFieldMap } from '@dockflow/plugin-music/functions/music-metadata-depth/index';
import type { ProbeResult } from './metadata-snapshot';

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
