import { clampDelayMs } from './clamp-delay-ms';

/**
 * Subtitle cue time under delay + fps resync: a cue authored for
 * `fpsFrom` shown against `fpsTo` media scales by fpsFrom/fpsTo
 * (23.976 ↔ 25), then the fixed delay applies.
 */
export function resyncCueTime(
  cueSec: number,
  delayMs: number,
  fpsFrom: number | null,
  fpsTo: number | null,
): number {
  const scale = fpsFrom && fpsTo && fpsFrom > 0 && fpsTo > 0 ? fpsFrom / fpsTo : 1;
  return Math.max(0, cueSec * scale + clampDelayMs(delayMs) / 1000);
}
