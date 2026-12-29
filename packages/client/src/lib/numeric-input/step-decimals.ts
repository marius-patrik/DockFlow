/** Decimal places a step value needs (0.25 → 2, 0.05 → 2, 4 → 0). */
export function stepDecimals(step: number): number {
  if (!Number.isFinite(step) || step >= 1) return 0;
  const text = String(step);
  const dot = text.indexOf('.');
  if (dot < 0) return 0;
  return Math.min(6, text.length - dot - 1);
}
