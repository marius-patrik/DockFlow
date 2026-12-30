import { type MusicNowPlayingSnapshot } from './music-shell';
import { musicShellState } from '@dockflow/plugin-music/functions/music-shell';

export function getMusicNowPlaying(): MusicNowPlayingSnapshot | null {
  return musicShellState.snapshot;
}
