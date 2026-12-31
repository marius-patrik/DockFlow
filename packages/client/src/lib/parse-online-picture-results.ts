import type { OnlinePicture } from '@dockflow/plugin-slide/functions/slide-insert';

/** Parse an Openverse image search response (Creative Commons). */
export function parseOnlinePictureResults(json: unknown): OnlinePicture[] {
  const results = (json as { results?: unknown[] })?.results;
  if (!Array.isArray(results)) return [];
  const out: OnlinePicture[] = [];
  for (const raw of results) {
    if (!raw || typeof raw !== 'object') continue;
    const r = raw as Record<string, unknown>;
    const url = typeof r.url === 'string' ? r.url : '';
    if (!/^https:\/\//.test(url)) continue;
    out.push({
      id: String(r.id ?? url),
      title: String(r.title ?? 'Untitled').slice(0, 200),
      url,
      thumbnail: typeof r.thumbnail === 'string' ? r.thumbnail : url,
      creator: String(r.creator ?? '').slice(0, 120),
      licence:
        `CC ${String(r.license ?? '').toUpperCase()} ${String(r.license_version ?? '')}`.trim(),
      width: typeof r.width === 'number' ? r.width : 800,
      height: typeof r.height === 'number' ? r.height : 600,
    });
  }
  return out;
}
