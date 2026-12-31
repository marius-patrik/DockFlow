import type { PlaylistFileFormat } from '@dockflow/plugin-music/functions/music-playlist-io';

export function detectPlaylistFormat(
  content: string,
  filename?: string | null,
): PlaylistFileFormat {
  const extension = filename?.toLowerCase().match(/\.([a-z0-9]+)$/)?.[1];
  if (extension === 'm3u' || extension === 'm3u8') return 'm3u';
  if (extension === 'pls') return 'pls';
  if (extension === 'xspf') return 'xspf';
  if (extension === 'csv' || extension === 'tsv') return 'csv';
  if (extension === 'json') return 'json';
  const head = content.slice(0, 4096);
  if (/^\s*\[playlist\]/i.test(head) || /^\s*File\d+\s*=/im.test(head)) return 'pls';
  if (/<playlist[\s>]/i.test(head) && /xspf/i.test(head)) return 'xspf';
  if (
    /<!DOCTYPE\s+plist/i.test(head) ||
    (/<plist[\s>]/i.test(head) && /<key>Tracks<\/key>/.test(content))
  ) {
    return 'itunes-xml';
  }
  if (/^\s*#EXTM3U/m.test(head) || /^\s*#EXTINF:/m.test(head)) return 'm3u';
  if (/^\s*[[{]/.test(head)) {
    try {
      JSON.parse(content);
      return 'json';
    } catch {
      // fall through to text
    }
  }
  const firstLine = content.split(/\r?\n/, 1)[0] ?? '';
  if (/(track\s*name|artist|title|album|isrc)/i.test(firstLine) && /[,;\t]/.test(firstLine)) {
    return 'csv';
  }
  return 'text';
}
