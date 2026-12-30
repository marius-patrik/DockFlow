import type { SleepTimer } from './music-playback';

export function sleepTimerFromMinutes(minutes: number, nowMs: number): SleepTimer {
  return minutes > 0 ? { kind: 'minutes', endsAtMs: nowMs + minutes * 60_000 } : null;
}
