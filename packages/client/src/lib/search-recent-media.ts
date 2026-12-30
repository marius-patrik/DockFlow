import type { RecentMedia } from './video-open';

export function searchRecentMedia(list: RecentMedia[], query: string): RecentMedia[] {
  const needle = query.trim().toLowerCase();
  if (!needle) return list;
  return list.filter(
    (item) =>
      item.title.toLowerCase().includes(needle) || item.target.toLowerCase().includes(needle),
  );
}
