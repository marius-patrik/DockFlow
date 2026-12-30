import { projectedWatchPosition } from './projected-watch-position';
import type { WatchCommand, WatchState } from './video-sout';

export function applyWatchCommand(
  state: WatchState,
  command: WatchCommand,
  nowMs: number,
): WatchState {
  const current = projectedWatchPosition(state, nowMs);
  const next: WatchState = {
    ...state,
    positionSec: current,
    revision: state.revision + 1,
    updatedAtMs: nowMs,
  };
  switch (command.kind) {
    case 'play':
      next.playing = true;
      break;
    case 'pause':
      next.playing = false;
      break;
    case 'seek':
      next.positionSec = Math.max(
        0,
        state.durationSec !== null
          ? Math.min(state.durationSec, command.positionSec)
          : command.positionSec,
      );
      break;
    case 'rate':
      next.rate = Math.min(4, Math.max(0.25, command.rate));
      break;
    case 'title':
      next.title = command.title.slice(0, 300);
      if (command.path !== undefined) next.path = command.path;
      if (command.durationSec !== undefined) next.durationSec = command.durationSec;
      next.positionSec = 0;
      next.playing = false;
      break;
  }
  return next;
}
