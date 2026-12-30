import { musicShellState } from '@dockflow/lib/music-shell';
import type { MusicShellCommand } from './music-shell';

/** Run a transport command; false when no Music panel is mounted. */
export function runMusicShellCommand(command: MusicShellCommand): boolean {
  if (!musicShellState.handler) return false;
  musicShellState.handler(command);
  return true;
}
