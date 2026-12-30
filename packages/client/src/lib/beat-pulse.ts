/**
 * Beat pulse 0..1: how far the current bass energy sits above its
 * rolling average. Stateless — caller keeps the average.
 */
export function beatPulse(bassEnergy: number, rollingAverage: number): number {
  if (rollingAverage <= 0.01) return 0;
  return Math.min(1, Math.max(0, (bassEnergy / rollingAverage - 1.15) / 0.85));
}
