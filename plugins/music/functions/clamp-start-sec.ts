/** Clamp a start-at offset to a sane range (0 .. 24 h). */
export function clampStartSec(value: number): number {
  if (!Number.isFinite(value) || value <= 0) return 0;
  return Math.min(Math.floor(value), 24 * 60 * 60);
}
