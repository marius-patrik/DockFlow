import { parseScheduleTime } from './parse-schedule-time';

export const SCHEDULE_LIGHT_FALLBACK = 7 * 60;
export const SCHEDULE_DARK_FALLBACK = 19 * 60;

/**
 * Scheduled colour mode (UX §7): light from the light time until the
 * dark time, dark otherwise. An inverted schedule (light at 19:00,
 * dark at 07:00 — night-shift hours) wraps midnight the same way;
 * equal times resolve dark, so the schedule never flickers.
 */
export function resolveScheduledTheme(
  lightAt: unknown,
  darkAt: unknown,
  now: Date,
): 'dark' | 'light' {
  const light = parseScheduleTime(lightAt, SCHEDULE_LIGHT_FALLBACK);
  const dark = parseScheduleTime(darkAt, SCHEDULE_DARK_FALLBACK);
  if (light === dark) return 'dark';
  const minutes = now.getHours() * 60 + now.getMinutes();
  const inLightWindow =
    light < dark ? minutes >= light && minutes < dark : minutes >= light || minutes < dark;
  return inLightWindow ? 'light' : 'dark';
}
