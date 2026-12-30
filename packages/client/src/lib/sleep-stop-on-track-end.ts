import type { SleepTimerV2 } from './music-playback-engine';

/** Stop decision when a track ends under a sleep timer. */
export function sleepStopOnTrackEnd(
  timer: SleepTimerV2,
  input: { isLastInContext: boolean },
): boolean {
  if (timer?.kind === 'end-of-track') return true;
  if (timer?.kind === 'end-of-context') return input.isLastInContext;
  return false;
}
