import { type MusicNowPlayingSnapshot, musicShellState } from './music-shell';

export function getMusicNowPlaying(): MusicNowPlayingSnapshot | null {
  return musicShellState.snapshot;
}
