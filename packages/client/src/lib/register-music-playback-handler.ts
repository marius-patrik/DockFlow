import { type MusicPlaybackRequest } from './music-shell';
import { musicShellState } from '@dockflow/plugin-music/functions/music-shell';

/** Panel registers its playback handler; drains any pending request. */
export function registerMusicPlaybackHandler(
  next: (request: MusicPlaybackRequest) => void,
): () => void {
  musicShellState.playbackHandler = next;
  if (musicShellState.pendingPlayback) {
    const request = musicShellState.pendingPlayback;
    musicShellState.pendingPlayback = null;
    next(request);
  }
  return () => {
    if (musicShellState.playbackHandler === next) musicShellState.playbackHandler = null;
  };
}
