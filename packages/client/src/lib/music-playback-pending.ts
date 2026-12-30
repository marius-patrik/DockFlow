import { musicShellState } from './music-shell';

export function musicPlaybackPending(): boolean {
  return musicShellState.pendingPlayback !== null;
}
