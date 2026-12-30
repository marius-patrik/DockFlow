import { musicShellState } from '@dockflow/plugin-music/functions/music-shell';
import type { MusicNowPlayingSnapshot } from './music-shell';

export function getMusicNowPlaying(): MusicNowPlayingSnapshot | null {
  return musicShellState.snapshot;
}
