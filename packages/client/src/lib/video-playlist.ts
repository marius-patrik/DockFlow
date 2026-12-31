/** Pure playlist/queue/chapter/bookmark helpers (Video slice 13,
 * parity §11 + §14). Server + client share these; the server owns
 * persistence (playlists/bookmarks in Postgres), the client owns the
 * live play queue, both run the same ordering rules. */
export interface PlaylistRow {
  /** Library item id, or a queue-local id for ad-hoc entries. */
  id: number;
  target: string;
  title: string;
  durationSec: number | null;
  artist: string | null;
  album: string | null;
  track: number | null;
  rating: number;
  watched: boolean;
  missing: boolean;
  kind: string;
}
export const PLAYLIST_SORT_KEYS = [
  'title',
  'duration',
  'artist',
  'album',
  'track',
  'rating',
  'kind',
] as const;
export type PlaylistSortKey = (typeof PLAYLIST_SORT_KEYS)[number];
export type RepeatMode = 'off' | 'one' | 'all';
export interface ChapterLike {
  startSec: number;
  endSec: number;
  title: string | null;
}
export interface BookmarkLike {
  path: string;
  positionSec: number;
  name: string;
}
