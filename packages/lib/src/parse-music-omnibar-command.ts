import { foldMusicText } from '@dockflow/lib/fold-music-text';
import { COMMAND_VERBS, type MusicShellCommand } from '@dockflow/lib/music-shell';

export function parseMusicOmnibarCommand(input: string): MusicShellCommand | null {
  return COMMAND_VERBS[foldMusicText(input)] ?? null;
}
