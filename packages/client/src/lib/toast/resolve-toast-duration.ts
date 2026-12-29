/**
 * Toast auto-dismiss duration (STYLING-ENGINE §R): the setting is in
 * seconds (2-30, stock 6); the toast primitive takes milliseconds.
 * Hover/focus still pauses the timer (primitive behaviour).
 */
export function resolveToastDurationMs(value: unknown): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return 6000;
  return Math.min(30, Math.max(2, value)) * 1000;
}
