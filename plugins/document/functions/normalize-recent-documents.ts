import type { RecentDocument } from './backstage';
import { isRecord } from './backstage-is-record';
import { sortRecentDocuments } from './sort-recent-documents';

export function normalizeRecentDocuments(value: unknown): RecentDocument[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  const out: RecentDocument[] = [];
  for (const item of value) {
    if (!isRecord(item)) continue;
    const id = typeof item.id === 'string' ? item.id : '';
    const title = typeof item.title === 'string' ? item.title : '';
    if (!id || !title || seen.has(id)) continue;
    seen.add(id);
    out.push({
      id,
      title,
      path: typeof item.path === 'string' ? item.path : '',
      openedAt: typeof item.openedAt === 'number' ? item.openedAt : 0,
      pinned: item.pinned === true,
    });
  }
  return sortRecentDocuments(out);
}
