import { type MusicPlaybackRequest } from './music-shell';
import { musicShellState } from '@dockflow/plugin-music/functions/music-shell';

/** Ask Music to play library tracks; queues until the panel mounts. */
export function requestMusicPlayback(request: MusicPlaybackRequest): void {
  if (request.trackIds.length === 0) return;
  if (musicShellState.playbackHandler) musicShellState.playbackHandler(request);
  else musicShellState.pendingPlayback = request;
}
