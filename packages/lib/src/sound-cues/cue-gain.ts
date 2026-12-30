/**
 * Slider 0-100 → WebAudio gain. Quadratic so the low end is fine
 * grained, capped at 0.15 so even full volume is a cue, not an
 * alarm.
 */
export function cueGain(volume: number): number {
  const clamped = Math.min(100, Math.max(0, volume));
  return (clamped / 100) ** 2 * 0.15;
}
