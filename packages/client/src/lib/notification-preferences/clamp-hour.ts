/** Clamp a value to a whole local hour 0-23; junk becomes `fallback`. */
export function clampHour(value: unknown, fallback: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
  return Math.min(23, Math.max(0, Math.trunc(value)));
}
