export function clampDelayMs(ms: number): number {
  if (!Number.isFinite(ms)) return 0;
  return Math.min(60_000, Math.max(-60_000, Math.round(ms)));
}
