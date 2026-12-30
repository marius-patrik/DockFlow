import type { SyncedLyricLine } from './music-library';

/** Index of the lyric line active at positionMs (-1 before the first). */
export function activeLyricIndex(lines: SyncedLyricLine[], positionMs: number): number {
  let index = -1;
  for (let i = 0; i < lines.length; i += 1) {
    if ((lines[i]?.atMs ?? Infinity) <= positionMs) index = i;
    else break;
  }
  return index;
}
