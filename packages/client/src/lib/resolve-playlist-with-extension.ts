import { parsePodcastFeed } from './parse-podcast-feed';
import type { ResolvedPlaylistItem, VideoExtension } from './video-extensions';
import { jsonItems } from './video-extensions-json-items';
import { playableUrl } from './video-extensions-playable-url';

export function resolvePlaylistWithExtension(
  ext: VideoExtension,
  text: string,
  baseUrl: string,
): ResolvedPlaylistItem[] {
  const format = ext.playlist?.format;
  if (!format) return [];
  if (format === 'rss' || format === 'atom') {
    return parsePodcastFeed(text)
      .episodes.map((episode) => {
        const url = playableUrl(episode.url, baseUrl);
        return url ? { title: episode.title, url } : null;
      })
      .filter((item): item is ResolvedPlaylistItem => item !== null)
      .slice(0, 500);
  }
  if (format === 'json') return jsonItems(ext, text, baseUrl);
  if (format === 'pls') {
    const out: ResolvedPlaylistItem[] = [];
    const files = new Map<string, string>();
    const titles = new Map<string, string>();
    for (const line of text.split(/\r?\n/)) {
      const file = /^File(\d+)=(.+)$/i.exec(line.trim());
      if (file) files.set(file[1] as string, (file[2] as string).trim());
      const title = /^Title(\d+)=(.+)$/i.exec(line.trim());
      if (title) titles.set(title[1] as string, (title[2] as string).trim());
    }
    for (const [index, raw] of [...files.entries()].sort((a, b) => Number(a[0]) - Number(b[0]))) {
      const url = playableUrl(raw, baseUrl);
      if (url) out.push({ title: titles.get(index) ?? url, url });
    }
    return out.slice(0, 500);
  }
  // m3u / m3u8: #EXTINF titles precede their stream URL.
  const out: ResolvedPlaylistItem[] = [];
  let pendingTitle: string | null = null;
  for (const line of text.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    if (trimmed.startsWith('#EXTINF')) {
      pendingTitle = trimmed.split(',').slice(1).join(',').trim() || null;
      continue;
    }
    if (trimmed.startsWith('#')) continue;
    const url = playableUrl(trimmed, baseUrl);
    if (url) out.push({ title: pendingTitle ?? url, url });
    pendingTitle = null;
    if (out.length >= 500) break;
  }
  return out;
}
