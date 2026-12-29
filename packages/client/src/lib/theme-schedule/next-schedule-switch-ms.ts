import { parseScheduleTime } from './parse-schedule-time';
import { SCHEDULE_DARK_FALLBACK, SCHEDULE_LIGHT_FALLBACK } from './resolve-scheduled-theme';

/**
 * Milliseconds until the next scheduled theme switch, so the shell
 * arms one timer for the exact boundary instead of polling. Always
 * positive: a boundary exactly now schedules tomorrow's.
 */
export function nextScheduleSwitchMs(lightAt: unknown, darkAt: unknown, now: Date): number {
  const boundaries = [
    parseScheduleTime(lightAt, SCHEDULE_LIGHT_FALLBACK),
    parseScheduleTime(darkAt, SCHEDULE_DARK_FALLBACK),
  ];
  const nowMs =
    ((now.getHours() * 60 + now.getMinutes()) * 60 + now.getSeconds()) * 1000 +
    now.getMilliseconds();
  const dayMs = 24 * 60 * 60 * 1000;
  let best = dayMs;
  for (const boundary of boundaries) {
    const delta = boundary * 60_000 - nowMs;
    best = Math.min(best, delta > 0 ? delta : delta + dayMs);
  }
  return best;
}
