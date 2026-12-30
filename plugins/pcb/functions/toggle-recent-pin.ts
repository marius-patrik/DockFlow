import type { RecentProject } from './project-templates';
import { sortRecent } from './project-templates-sort-recent';

export function toggleRecentPin(list: RecentProject[], path: string): RecentProject[] {
  return sortRecent(
    list.map((item) => (item.path === path ? { ...item, pinned: !item.pinned } : item)),
  );
}
