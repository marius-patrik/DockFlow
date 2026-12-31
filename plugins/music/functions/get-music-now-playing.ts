import { musicShellState } from '@dockflow/lib/music-shell';
import type { MusicNowPlayingSnapshot } from './music-shell';

export function getMusicNowPlaying(): MusicNowPlayingSnapshot | null {
  return musicShellState.snapshot;
}
