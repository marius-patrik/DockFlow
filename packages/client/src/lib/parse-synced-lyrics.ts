import type { SyncedLyricLine } from './music-library';

/** Parse LRC synced lyrics ([mm:ss.xx] lines, multiple stamps per line). */
export function parseSyncedLyrics(lrc: string | null | undefined): SyncedLyricLine[] {
  if (!lrc) return [];
  const lines: SyncedLyricLine[] = [];
  for (const raw of lrc.split(/\r?\n/)) {
    const stamps = [...raw.matchAll(/\[(\d{1,3}):(\d{2})(?:[.:](\d{1,3}))?\]/g)];
    if (stamps.length === 0) continue;
    const text = raw.replace(/\[(\d{1,3}):(\d{2})(?:[.:](\d{1,3}))?\]/g, '').trim();
    for (const stamp of stamps) {
      const minutes = Number(stamp[1]);
      const seconds = Number(stamp[2]);
      const fraction = stamp[3] ? Number(stamp[3].padEnd(3, '0')) : 0;
      lines.push({ atMs: minutes * 60_000 + seconds * 1000 + fraction, text });
    }
  }
  return lines.sort((a, b) => a.atMs - b.atMs);
}
