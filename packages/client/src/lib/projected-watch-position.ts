import type { WatchState } from './video-sout';

export function projectedWatchPosition(state: WatchState, nowMs: number): number {
  const elapsed = state.playing ? Math.max(0, (nowMs - state.updatedAtMs) / 1000) * state.rate : 0;
  const projected = state.positionSec + elapsed;
  return state.durationSec !== null
    ? Math.min(state.durationSec, Math.max(0, projected))
    : Math.max(0, projected);
}
