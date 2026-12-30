import { listeners, type MusicNowPlayingSnapshot, musicShellState } from './music-shell';

function emit() {
  for (const listener of listeners) listener();
}

export function publishMusicNowPlaying(next: MusicNowPlayingSnapshot | null): void {
  const signature = JSON.stringify(next);
  if (signature === JSON.stringify(musicShellState.snapshot)) return;
  musicShellState.snapshot = next;
  emit();
}
