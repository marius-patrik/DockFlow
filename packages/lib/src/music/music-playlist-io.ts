export const PLAYLIST_FILE_FORMATS = [
  'm3u',
  'pls',
  'xspf',
  'csv',
  'json',
  'text',
  'itunes-xml',
] as const;

export type PlaylistFileFormat = (typeof PLAYLIST_FILE_FORMATS)[number];

export interface PlaylistEntry {
  title: string;
  artist: string;
  album: string;
  durationMs: number | null;
  isrc: string | null;
  /** Path or URL as written in the file (relative paths resolved when a base path is given). */
  location: string | null;
}

export interface ParsedPlaylist {
  name: string | null;
  entries: PlaylistEntry[];
}

export interface ParsedPlaylistFile {
  format: PlaylistFileFormat;
  playlists: ParsedPlaylist[];
}

export interface MatchableTrack {
  id: number;
  title: string;
  artist: string;
  album: string;
  durationMs: number | null;
  isrc?: string | null;
  location?: string | null;
}

export type PlaylistMatchMethod = 'isrc' | 'location' | 'artist-title' | 'title';

export interface PlaylistEntryMatch {
  entry: PlaylistEntry;
  trackId: number | null;
  /** 0-100; entries below the match threshold report trackId null. */
  confidence: number;
  method: PlaylistMatchMethod | null;
}

export const MAX_ENTRIES = 5000;

export const MAX_PLAYLISTS = 50;

export const CSV_COLUMNS: Array<[keyof PlaylistEntry, RegExp]> = [
  ['title', /^(track\s*name|title|name|song|track)$/i],
  ['artist', /^(artist\s*name\(s\)|artist\s*name|artist|artists|performer)$/i],
  ['album', /^(album\s*name|album)$/i],
  ['isrc', /^isrc$/i],
  ['location', /^(location|path|file|uri|url|track\s*uri)$/i],
];
