import type { SleepTimer } from '@dockflow/plugin-music/functions/music-playback';

export function sleepTimerExpired(timer: SleepTimer, nowMs: number): boolean {
  return timer?.kind === 'minutes' && nowMs >= timer.endsAtMs;
}
