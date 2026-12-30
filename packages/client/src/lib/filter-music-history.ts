import {
  DAY_MS,
  type MusicHistoryEntryLike,
  type MusicStatsPeriod,
} from '@dockflow/plugin-music/functions/music-stats';
import { fold } from './music-stats-fold';
import { musicStatsPeriodStart } from './music-stats-period-start';
import { playedTime } from './music-stats-played-time';

export function filterMusicHistory<T extends MusicHistoryEntryLike>(
  entries: readonly T[],
  options: { period?: MusicStatsPeriod; query?: string; now?: number | undefined } = {},
): T[] {
  const now = options.now ?? Date.now();
  const start = musicStatsPeriodStart(options.period ?? 'all', now);
  const needle = fold(options.query ?? '');
  return entries.filter((entry) => {
    const time = playedTime(entry);
    if (start != null && (time < start || time > now + DAY_MS)) return false;
    if (!needle) return true;
    const haystack = fold(
      `${entry.title} ${entry.artist} ${entry.album} ${entry.contextLabel ?? ''}`,
    );
    return needle.split(/\s+/).every((word) => haystack.includes(word));
  });
}
