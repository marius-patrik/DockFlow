import type { RecentDocument } from './backstage';
import { sortRecentDocuments } from './sort-recent-documents';

export function pushRecentDocument(
  list: RecentDocument[],
  entry: Omit<RecentDocument, 'pinned'> & { pinned?: boolean },
  cap = 20,
): RecentDocument[] {
  const existing = list.find((item) => item.id === entry.id);
  const merged: RecentDocument = {
    ...entry,
    pinned: entry.pinned ?? existing?.pinned ?? false,
  };
  return sortRecentDocuments([merged, ...list.filter((item) => item.id !== entry.id)]).slice(
    0,
    Math.max(1, cap),
  );
}
