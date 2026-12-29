/** Hover dwell before the preview card opens, clamped to 0–3000 ms. */
export function clampPinnedHoverDelay(value: unknown): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return 600;
  return Math.min(3000, Math.max(0, Math.round(value)));
}
