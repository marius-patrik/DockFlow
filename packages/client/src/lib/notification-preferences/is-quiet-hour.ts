import { clampHour } from './clamp-hour';

/**
 * Is `hour` inside the quiet window [start, end)? The window may wrap
 * midnight (22 → 7). Start equal to end is an empty window, never a
 * 24-hour one, so equal sliders cannot silence the app by accident.
 */
export function isQuietHour(hour: number, start: number, end: number): boolean {
  const at = clampHour(hour, 0);
  const from = clampHour(start, 22);
  const to = clampHour(end, 7);
  if (from === to) return false;
  if (from < to) return at >= from && at < to;
  return at >= from || at < to;
}
