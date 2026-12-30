import { type MusicShellCommand, musicShellState } from './music-shell';

/** Panel registers its transport handler; returns an unregister fn. */
export function registerMusicShellHandler(next: (command: MusicShellCommand) => void): () => void {
  musicShellState.handler = next;
  return () => {
    if (musicShellState.handler === next) musicShellState.handler = null;
  };
}
