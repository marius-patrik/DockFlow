import { PLAYLIST_EXTENSIONS } from './video-open';

export function isPlaylistFileName(name: string): boolean {
  const lower = name.toLowerCase();
  return PLAYLIST_EXTENSIONS.some((ext) => lower.endsWith(ext));
}
