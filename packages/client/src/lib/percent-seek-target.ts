/** Seek target for a 0–9 percent key, or null when duration unknown. */
export function percentSeekTarget(digit: number, durationSec: number): number | null {
  if (!Number.isInteger(digit) || digit < 0 || digit > 9) return null;
  if (!Number.isFinite(durationSec) || durationSec <= 0) return null;
  return (digit / 10) * durationSec;
}
