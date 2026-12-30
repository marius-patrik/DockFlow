import type { PlaylistRow } from './video-playlist';

export function playlistTotals(
  rows: PlaylistRow[],
  currentIndex: number,
  positionSec: number,
): { totalSec: number; remainingSec: number; unknownDurations: number } {
  const totalSec = rows.reduce((sum, row) => sum + (row.durationSec ?? 0), 0);
  const before = rows
    .slice(0, Math.max(0, currentIndex))
    .reduce((sum, row) => sum + (row.durationSec ?? 0), 0);
  const current = rows[currentIndex]?.durationSec ?? 0;
  const elapsed = before + Math.min(positionSec, current || positionSec);
  return {
    totalSec,
    remainingSec: Math.max(0, totalSec - elapsed),
    unknownDurations: rows.filter((row) => row.durationSec === null).length,
  };
}
