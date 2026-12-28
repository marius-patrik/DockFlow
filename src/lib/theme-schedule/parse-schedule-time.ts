/**
 * Parse an `HH:MM` schedule time (`appearance.themeScheduleLightAt` /
 * `…DarkAt`, UX §7) into minutes since local midnight. Junk resolves
 * to the caller's fallback rather than a guessed time, so a mistyped
 * value keeps the documented 07:00 / 19:00 switch instead of silently
 * moving it.
 */
export function parseScheduleTime(value: unknown, fallbackMinutes: number): number {
  if (typeof value !== 'string') return fallbackMinutes;
  const match = /^([01]?\d|2[0-3]):([0-5]\d)$/.exec(value.trim());
  if (!match) return fallbackMinutes;
  return Number(match[1]) * 60 + Number(match[2]);
}
