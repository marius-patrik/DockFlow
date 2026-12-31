import { musicShellState } from '@dockflow/plugin-music/functions/music-shell';

export function musicPlaybackPending(): boolean {
  return musicShellState.pendingPlayback !== null;
}
