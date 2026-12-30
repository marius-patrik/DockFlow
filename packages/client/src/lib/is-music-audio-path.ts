import { MUSIC_AUDIO_EXTENSIONS } from './music-shell';

export function isMusicAudioPath(path: string): boolean {
  const lower = path.toLowerCase();
  return MUSIC_AUDIO_EXTENSIONS.some((ext) => lower.endsWith(ext));
}
