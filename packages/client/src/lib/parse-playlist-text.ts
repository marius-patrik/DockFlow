import type { PlaylistEntry } from '@dockflow/plugin-music/functions/music-playlist-io';
import { decodeXml } from './video-open-decode-xml';

/** Parse M3U/PLS/XSPF/ASX/WPL/CUE playlist text into ordered entries.
 * Relative targets stay relative; the server resolves them against
 * the playlist location. */
export function parsePlaylistText(name: string, text: string): PlaylistEntry[] {
  const lower = name.toLowerCase();
  const entries: PlaylistEntry[] = [];
  if (lower.endsWith('.pls')) {
    const files = new Map<number, string>();
    const titles = new Map<number, string>();
    for (const line of text.split(/\r?\n/)) {
      const file = line.match(/^File(\d+)=(.+)$/i);
      const title = line.match(/^Title(\d+)=(.+)$/i);
      if (file) files.set(Number(file[1]), (file[2] ?? '').trim());
      if (title) titles.set(Number(title[1]), (title[2] ?? '').trim());
    }
    for (const index of [...files.keys()].sort((a, b) => a - b))
      entries.push({ target: files.get(index) ?? '', title: titles.get(index) ?? null });
    return entries.filter((entry) => entry.target);
  }
  if (lower.endsWith('.xspf') || lower.endsWith('.asx') || lower.endsWith('.wpl')) {
    const trackBlocks = text.split(/<track[\s>]/i).slice(1);
    if (trackBlocks.length > 0) {
      for (const block of trackBlocks) {
        const location =
          block.match(/<location>([^<]+)<\/location>/i)?.[1] ??
          block.match(/<ref\s+href="([^"]+)"/i)?.[1] ??
          block.match(/<media\s+src="([^"]+)"/i)?.[1];
        if (!location) continue;
        const title = block.match(/<title>([^<]+)<\/title>/i)?.[1];
        entries.push({
          target: decodeXml(location.trim()),
          title: title ? decodeXml(title.trim()) : null,
        });
      }
      return entries;
    }
    for (const match of text.matchAll(/(?:href|src)="([^"]+)"/gi))
      entries.push({ target: decodeXml(match[1] ?? ''), title: null });
    return entries.filter((entry) => entry.target);
  }
  if (lower.endsWith('.cue')) {
    for (const line of text.split(/\r?\n/)) {
      const file = line.match(/^\s*FILE\s+"([^"]+)"/i) ?? line.match(/^\s*FILE\s+(\S+)/i);
      if (file) entries.push({ target: file[1] ?? '', title: null });
    }
    return entries.filter((entry) => entry.target);
  }
  // M3U / M3U8 (also the fallback for unknown playlist text).
  let pendingTitle: string | null = null;
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) continue;
    if (line.startsWith('#EXTINF:')) {
      const comma = line.indexOf(',');
      pendingTitle = comma >= 0 ? line.slice(comma + 1).trim() || null : null;
    } else if (!line.startsWith('#')) {
      entries.push({ target: line, title: pendingTitle });
      pendingTitle = null;
    }
  }
  return entries;
}
