/**
 * Pure metadata logic for Music slice 6: tag normalisation, facet
 * grouping (genre/composer/year/decade), common-field detection for the
 * batch editor and filename-pattern parsing. Shared by panel, server
 * probe/editor procedures, smart playlists and smoke tests.
 */
import type { LibraryTrackLike } from './music-library';
export interface MusicMetadata {
  albumArtist: string;
  composer: string;
  genre: string;
  year: number | null;
  trackNo: number | null;
  discNo: number | null;
  rating: number;
  bpm: number | null;
  musicalKey: string;
}
export type MetadataTrackLike = LibraryTrackLike & {
  [K in keyof MusicMetadata]?: MusicMetadata[K] | undefined;
};
export type MusicFacet = 'genre' | 'composer' | 'year' | 'decade';
export interface MusicFacetGroup<T extends MetadataTrackLike> {
  key: string;
  label: string;
  tracks: T[];
  totalDurationMs: number;
  artworkUrl: string | null;
}
export const MUSIC_METADATA_FIELDS = [
  'title',
  'artist',
  'album',
  'albumArtist',
  'composer',
  'genre',
  'year',
  'trackNo',
  'discNo',
  'rating',
  'bpm',
  'musicalKey',
  'isrc',
  'artworkUrl',
  // Extended metadata (slice 29), stored in extended_metadata jsonb.
  'artists',
  'barcode',
  'catalogueNumber',
  'label',
  'copyright',
  'compilation',
  'work',
  'movement',
  'conductor',
  'orchestra',
  'soloist',
  'artistSort',
  'albumSort',
  'titleSort',
  'musicBrainzRecordingId',
  'musicBrainzReleaseId',
  'musicBrainzArtistId',
  'embeddedLyrics',
  'replayGainTrackGainDb',
  'replayGainTrackPeak',
  'replayGainAlbumGainDb',
  'replayGainAlbumPeak',
  'tagPlayCount',
] as const;
export type MusicMetadataField = (typeof MUSIC_METADATA_FIELDS)[number];
export type MusicMetadataPatch = Partial<
  Record<MusicMetadataField, string | number | boolean | null | undefined>
>;
export { groupMusicFacet } from '../../../packages/client/src/lib/group-music-facet';
