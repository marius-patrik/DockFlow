import type { PlaylistRow } from './video-playlist';

/** Remove duplicate targets (keep first) and report how many went. */
export function dedupePlaylistRows(rows: PlaylistRow[]): {
  rows: PlaylistRow[];
  removed: number;
} {
  const seen = new Set<string>();
  const kept = rows.filter((row) => {
    if (seen.has(row.target)) return false;
    seen.add(row.target);
    return true;
  });
  return { rows: kept, removed: rows.length - kept.length };
}
