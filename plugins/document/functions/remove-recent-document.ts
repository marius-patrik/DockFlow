import type { RecentDocument } from './backstage';

export function removeRecentDocument(list: RecentDocument[], id: string): RecentDocument[] {
  return list.filter((item) => item.id !== id);
}
