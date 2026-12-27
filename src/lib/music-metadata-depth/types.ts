/**
 * Extended music metadata record (slice 29,
 * docs/plans/music-metadata-depth.md). Stored as jsonb beside the core
 * columns; every read path junk-repairs through
 * `normalizeExtendedMetadata`.
 */
export interface ExtendedMusicMetadata {
  artists: string[];
  barcode: string;
  catalogueNumber: string;
  label: string;
  copyright: string;
  compilation: boolean;
  work: string;
  movement: string;
  conductor: string;
  orchestra: string;
  soloist: string;
  artistSort: string;
  albumSort: string;
  titleSort: string;
  musicBrainzRecordingId: string;
  musicBrainzReleaseId: string;
  musicBrainzArtistId: string;
  lyrics: string;
  lyricsSynced: boolean;
  replayGainTrackGainDb: number | null;
  replayGainTrackPeak: number | null;
  replayGainAlbumGainDb: number | null;
  replayGainAlbumPeak: number | null;
  tagPlayCount: number | null;
  artworkSource: string;
  artworkObject: string;
  artistImageObject: string;
  bookletObjects: string[];
  genrePath: string[];
}

export type ExtendedMusicMetadataPatch = Partial<ExtendedMusicMetadata>;

export const EMPTY_EXTENDED_METADATA: ExtendedMusicMetadata = {
  artists: [],
  barcode: '',
  catalogueNumber: '',
  label: '',
  copyright: '',
  compilation: false,
  work: '',
  movement: '',
  conductor: '',
  orchestra: '',
  soloist: '',
  artistSort: '',
  albumSort: '',
  titleSort: '',
  musicBrainzRecordingId: '',
  musicBrainzReleaseId: '',
  musicBrainzArtistId: '',
  lyrics: '',
  lyricsSynced: false,
  replayGainTrackGainDb: null,
  replayGainTrackPeak: null,
  replayGainAlbumGainDb: null,
  replayGainAlbumPeak: null,
  tagPlayCount: null,
  artworkSource: '',
  artworkObject: '',
  artistImageObject: '',
  bookletObjects: [],
  genrePath: [],
};

export const EXTENDED_METADATA_TEXT_FIELDS = [
  'barcode',
  'catalogueNumber',
  'label',
  'copyright',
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
] as const;

export const EXTENDED_METADATA_NUMBER_FIELDS = [
  'replayGainTrackGainDb',
  'replayGainTrackPeak',
  'replayGainAlbumGainDb',
  'replayGainAlbumPeak',
] as const;

/** Flat field map used for file snapshots and conflict comparison. */
export type MetadataFieldMap = Record<string, string | number | boolean | string[] | null>;
