import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import type { ReadingListEntry } from '@dockflow/plugin-browser/functions/browser-reading-list/reading-list-entry';

/** Junk-tolerant parse of the persisted reading list (newest first). */
export function parseReadingList(raw: string | null): ReadingListEntry[] {
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const seen = new Set<string>();
    const out: ReadingListEntry[] = [];
    for (const item of parsed) {
      if (typeof item !== 'object' || item === null) continue;
      const record = item as Record<string, unknown>;
      const url = typeof record.url === 'string' ? record.url : '';
      if (!url || url === 'about:newtab' || seen.has(url)) continue;
      seen.add(url);
      out.push({
        url,
        title: typeof record.title === 'string' ? record.title : '',
        addedAt: typeof record.addedAt === 'number' ? record.addedAt : 0,
        read: record.read === true,
      });
    }
    return out.sort((a, b) => b.addedAt - a.addedAt);
  } catch (error) {
    ignoreCaughtError(
      'parse reading list',
      error,
      'junk persisted entries read as an empty reading list',
    );
    return [];
  }
}
