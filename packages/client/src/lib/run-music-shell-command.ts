import { musicShellState } from '@dockflow/plugin-music/functions/music-shell';
import type { MusicShellCommand } from './music-shell';

/** Run a transport command; false when no Music panel is mounted. */
export function runMusicShellCommand(command: MusicShellCommand): boolean {
  if (!musicShellState.handler) return false;
  musicShellState.handler(command);
  return true;
}
