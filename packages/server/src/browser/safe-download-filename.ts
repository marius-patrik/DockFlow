import { isControlCharacter } from '@dockflow/client/lib/is-control-character';

const UNSAFE_FILENAME_CHARS = new Set([...'<>:"|?*']);

/** Path-safe download filename: basename only, no traversal, no dotfiles. */
export function safeDownloadFilename(raw: string, fallback = 'download'): string {
  const base = raw.split(/[\\/]/).pop() ?? '';
  const cleaned = [...base]
    .map((char) => (UNSAFE_FILENAME_CHARS.has(char) || isControlCharacter(char) ? '_' : char))
    .join('')
    .replace(/^\.+/, '')
    .trim()
    .slice(0, 180);
  return cleaned || fallback;
}
