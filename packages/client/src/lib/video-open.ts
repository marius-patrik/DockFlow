/** Pure open/source helpers (Video slice 8, parity §1): pasted/dropped
 * text classification, playlist-file parsing, recent-media list,
 * queue operations, open-with options. Server + client share these;
 * the server still probes every byte before playback. */
export const VIDEO_FILE_EXTENSIONS = [
  '.mkv',
  '.mp4',
  '.m4v',
  '.mov',
  '.webm',
  '.avi',
  '.ts',
  '.m2ts',
  '.mts',
  '.wmv',
  '.flv',
  '.f4v',
  '.mpg',
  '.mpeg',
  '.ogv',
  '.ogg',
  '.3gp',
  '.3g2',
  '.vob',
  '.iso',
  '.mxf',
  '.dv',
  '.gif',
  '.webp',
  '.apng',
  '.m3u8',
] as const;
export const PLAYLIST_EXTENSIONS = [
  '.m3u',
  '.m3u8',
  '.pls',
  '.xspf',
  '.asx',
  '.wpl',
  '.cue',
] as const;
export type PastedSource =
  | { kind: 'url'; url: string }
  | { kind: 'magnet'; url: string; status: string }
  | { kind: 'playlist-url'; url: string }
  | { kind: 'path'; path: string }
  | { kind: 'unknown'; text: string };
export interface PlaylistEntry {
  target: string;
  title: string | null;
}
export interface RecentMedia {
  target: string;
  kind: 'file' | 'url';
  title: string;
  pinned: boolean;
  lastOpenedAt: number;
}
export const RECENT_CAP = 50;
export interface QueueItem {
  target: string;
  kind: 'file' | 'url';
  title: string;
  durationSec?: number | null;
  artist?: string | null;
  album?: string | null;
  track?: number | null;
  rating?: number;
  watched?: boolean;
}
export interface OpenWithOptions {
  startSec: number | null;
  endSec: number | null;
  rate: number;
  subtitlePath: string | null;
  playAndPause: boolean;
}
