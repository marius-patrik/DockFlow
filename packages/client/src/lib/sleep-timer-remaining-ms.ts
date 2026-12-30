import type { SleepTimer } from './music-playback';

export function sleepTimerRemainingMs(timer: SleepTimer, nowMs: number): number | null {
  return timer?.kind === 'minutes' ? Math.max(0, timer.endsAtMs - nowMs) : null;
}
