import type { SleepTimer } from '@dockflow/plugin-music/functions/music-playback';

export function sleepTimerFromMinutes(minutes: number, nowMs: number): SleepTimer {
  return minutes > 0 ? { kind: 'minutes', endsAtMs: nowMs + minutes * 60_000 } : null;
}
