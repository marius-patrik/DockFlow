import { foldMusicText } from './fold-music-text';
import { COMMAND_VERBS, type MusicShellCommand } from './music-shell';

export function parseMusicOmnibarCommand(input: string): MusicShellCommand | null {
  return COMMAND_VERBS[foldMusicText(input)] ?? null;
}
