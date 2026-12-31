import type { RecentDocument } from './backstage';
import { sortRecentDocuments } from './sort-recent-documents';

export function togglePinRecent(list: RecentDocument[], id: string): RecentDocument[] {
  return sortRecentDocuments(
    list.map((item) => (item.id === id ? { ...item, pinned: !item.pinned } : item)),
  );
}
