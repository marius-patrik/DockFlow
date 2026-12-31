import type { SleepMode, SleepPlan } from './video-session';
import { num } from './video-session-num';

export function sleepTimerPlan(input: {
  mode: SleepMode;
  minutes?: number | undefined;
  positionSec?: number | undefined;
  durationSec?: number | undefined;
  rate?: number | undefined;
  chapterEndsSec?: number[] | undefined;
  action?: 'pause' | 'stop' | undefined;
}): SleepPlan {
  const action = input.action === 'stop' ? 'stop' : 'pause';
  const rate = num(input.rate, 1, 0.1, 8);
  const position = num(input.positionSec, 0, 0, 7 * 24 * 3600);
  if (input.mode === 'minutes') {
    const minutes = num(input.minutes, 30, 1, 24 * 60);
    return { mode: input.mode, fireInSec: minutes * 60, action, reason: `in ${minutes} min` };
  }
  if (input.mode === 'end-of-chapter') {
    const ends = (input.chapterEndsSec ?? []).filter((e) => e > position).sort((a, b) => a - b);
    if (ends.length === 0)
      return { mode: input.mode, fireInSec: null, action, reason: 'no later chapter end' };
    return {
      mode: input.mode,
      fireInSec: ((ends[0] ?? 0) - position) / rate,
      action,
      reason: 'at chapter end',
    };
  }
  const duration = num(input.durationSec, 0, 0, 7 * 24 * 3600);
  if (duration <= position)
    return { mode: input.mode, fireInSec: null, action, reason: 'duration unknown or passed' };
  return {
    mode: input.mode,
    fireInSec: (duration - position) / rate,
    action,
    reason: 'at end of item',
  };
}
