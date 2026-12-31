import { DAY_MS, type MusicStatsPeriod } from '@dockflow/plugin-music/functions/music-stats';

/** Start instant (ms) for a period ending at `now`; null for all time. */
export function musicStatsPeriodStart(period: MusicStatsPeriod, now: number): number | null {
  if (period === 'all') return null;
  const days = Number.parseInt(period, 10);
  return now - days * DAY_MS;
}
