/** Autoraise delay bounds (ms); 0 = raise immediately on hover focus. */
export function clampAutoRaiseDelayMs(value: unknown): number {
  const number = typeof value === 'number' && Number.isFinite(value) ? value : 250;
  return Math.min(2000, Math.max(0, Math.round(number)));
}
