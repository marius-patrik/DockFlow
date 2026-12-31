export interface FilenamePatternTrack {
  title?: string | undefined;
  artist?: string | undefined;
  albumArtist?: string | undefined;
  album?: string | undefined;
  composer?: string | undefined;
  genre?: string | undefined;
  year?: number | null | undefined;
  trackNo?: number | null | undefined;
  discNo?: number | null | undefined;
}

export const FILENAME_TOKENS = [
  'albumartist',
  'artist',
  'album',
  'title',
  'composer',
  'genre',
  'year',
  'track',
  'disc',
] as const;
export type FilenameToken = (typeof FILENAME_TOKENS)[number];
