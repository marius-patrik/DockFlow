/** Equal-power fade-in factor for music.crossfadeSec (1 = full). */
export function crossfadeInFactor(elapsedSec: number, crossfadeSec: number): number {
  if (crossfadeSec <= 0 || !Number.isFinite(elapsedSec)) return 1;
  if (elapsedSec >= crossfadeSec) return 1;
  if (elapsedSec <= 0) return 0;
  return Math.sin((Math.PI / 2) * (elapsedSec / crossfadeSec));
}
