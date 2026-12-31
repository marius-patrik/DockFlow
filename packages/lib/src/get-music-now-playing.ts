import { musicShellState } from '@dockflow/lib/music/music-shell';
import type { MusicNowPlayingSnapshot } from '@dockflow/lib/music-shell';

export function getMusicNowPlaying(): MusicNowPlayingSnapshot | null {
  return musicShellState.snapshot;
}
