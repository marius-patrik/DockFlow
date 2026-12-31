import { UNSAFE_PATH_CHARS } from '@dockflow/plugin-music/functions/music-offline';

export function sanitizePathSegment(value: string, fallback: string): string {
  const cleaned = [...value]
    .map((char) => (UNSAFE_PATH_CHARS.has(char) || char.charCodeAt(0) < 32 ? '_' : char))
    .join('')
    .replace(/\s+/g, ' ')
    .trim();
  const trimmed = cleaned.replace(/^\.+/, '').replace(/\.+$/, '').slice(0, 120).trim();
  return trimmed || fallback;
}
