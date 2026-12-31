/** Equal-power fade-out factor for music.crossfadeSec (1 = full). */
export function crossfadeOutFactor(remainingSec: number, crossfadeSec: number): number {
  if (crossfadeSec <= 0 || !Number.isFinite(remainingSec)) return 1;
  if (remainingSec >= crossfadeSec) return 1;
  if (remainingSec <= 0) return 0;
  return Math.sin((Math.PI / 2) * (remainingSec / crossfadeSec));
}
