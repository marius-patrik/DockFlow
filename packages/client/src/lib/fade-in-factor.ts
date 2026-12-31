export function fadeInFactor(elapsedSec: number, crossfadeSec: number): number {
  if (crossfadeSec <= 0 || elapsedSec >= crossfadeSec) return 1;
  if (elapsedSec <= 0) return 0;
  return Math.sqrt(elapsedSec / crossfadeSec);
}
