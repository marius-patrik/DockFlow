import type { SleepTimer } from '@dockflow/plugin-music/functions/music-playback';

export function sleepTimerRemainingMs(timer: SleepTimer, nowMs: number): number | null {
  return timer?.kind === 'minutes' ? Math.max(0, timer.endsAtMs - nowMs) : null;
}
