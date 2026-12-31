import type { PlaylistRow } from './video-playlist';

/** Dead-entry scan result: split rows into alive and missing. */
export function scanDeadEntries(rows: PlaylistRow[]): {
  alive: PlaylistRow[];
  dead: PlaylistRow[];
} {
  return {
    alive: rows.filter((row) => !row.missing),
    dead: rows.filter((row) => row.missing),
  };
}
