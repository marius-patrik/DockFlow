import { DAY_MS, type MixHistoryLike } from '@dockflow/plugin-music/functions/music-dynamic-mixes';
import { timeMs } from './music-dynamic-mixes-time-ms';

export function playsInWindow(
  history: readonly MixHistoryLike[],
  now: number,
  fromDaysAgo: number,
  toDaysAgo: number,
): Map<number, number> {
  const counts = new Map<number, number>();
  for (const entry of history) {
    if (entry.trackId == null) continue;
    const played = timeMs(entry.playedAt);
    if (played == null) continue;
    const age = (now - played) / DAY_MS;
    if (age >= toDaysAgo && age <= fromDaysAgo) {
      counts.set(entry.trackId, (counts.get(entry.trackId) ?? 0) + 1);
    }
  }
  return counts;
}
