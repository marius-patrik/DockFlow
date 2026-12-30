import { ignoreCaughtError } from '@/lib/caught-error/ignore-caught-error';
import type { ResolvedPlaylistItem, VideoExtension } from './video-extensions';
import { playableUrl } from './video-extensions-playable-url';

export function jsonItems(
  ext: VideoExtension,
  text: string,
  baseUrl: string,
): ResolvedPlaylistItem[] {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch (error) {
    ignoreCaughtError(
      'parse extension playlist json',
      error,
      'unparseable JSON is the invalid-input outcome',
    );
    return [];
  }
  let list: unknown = parsed;
  const itemsPath = ext.playlist?.itemsPath;
  if (itemsPath) {
    for (const key of itemsPath.split('.').filter(Boolean)) {
      list =
        typeof list === 'object' && list !== null
          ? (list as Record<string, unknown>)[key]
          : undefined;
    }
  } else if (!Array.isArray(list) && typeof list === 'object' && list !== null) {
    const record = list as Record<string, unknown>;
    list = record.items ?? record.results ?? record.entries ?? [];
  }
  if (!Array.isArray(list)) return [];
  const urlField = ext.playlist?.urlField ?? 'url';
  const titleField = ext.playlist?.titleField ?? 'title';
  const out: ResolvedPlaylistItem[] = [];
  for (const entry of list.slice(0, 500)) {
    if (typeof entry === 'string') {
      const url = playableUrl(entry, baseUrl);
      if (url) out.push({ title: url, url });
      continue;
    }
    if (typeof entry !== 'object' || entry === null) continue;
    const record = entry as Record<string, unknown>;
    const rawUrl = record[urlField] ?? record.href ?? record.src;
    if (typeof rawUrl !== 'string') continue;
    const url = playableUrl(rawUrl, baseUrl);
    if (!url) continue;
    const title = record[titleField] ?? record.name;
    out.push({ title: typeof title === 'string' && title ? title.slice(0, 300) : url, url });
  }
  return out;
}
