/**
 * CSS duration value (`320ms`, `0.32s`) as milliseconds for the Web
 * Animations API; unparseable or negative values fall back so a
 * hand-edited theme layer can never strand a window mid-minimize.
 */
export function parseMotionDurationMs(value: string, fallbackMs: number): number {
  const match = value.trim().match(/^([\d.]+)(ms|s)$/);
  if (!match) return fallbackMs;
  const amount = Number.parseFloat(match[1] ?? '');
  if (!Number.isFinite(amount) || amount < 0) return fallbackMs;
  return match[2] === 's' ? amount * 1000 : amount;
}
