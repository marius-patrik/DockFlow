/** Auto-hide reveal/hide delay setting, clamped to the schema range. */
export function clampDockDelay(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value)
    ? Math.min(2000, Math.max(0, value))
    : 0;
}
