/** Equal-power fade factors for queue crossfade (out then in). */
export function fadeOutFactor(remainingSec: number, crossfadeSec: number): number {
  if (crossfadeSec <= 0 || remainingSec >= crossfadeSec) return 1;
  if (remainingSec <= 0) return 0;
  return Math.sqrt(remainingSec / crossfadeSec);
}
