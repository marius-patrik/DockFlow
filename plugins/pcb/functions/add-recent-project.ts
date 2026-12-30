import type { RecentProject } from './project-templates';
import { sortRecent } from './project-templates-sort-recent';

export function addRecentProject(
  list: RecentProject[],
  entry: { path: string; name: string },
  now = Date.now(),
): RecentProject[] {
  const existing = list.find((item) => item.path === entry.path);
  const next = list.filter((item) => item.path !== entry.path);
  next.push({
    path: entry.path,
    name: entry.name,
    pinned: existing?.pinned ?? false,
    missing: false,
    openedAt: now,
  });
  return sortRecent(next);
}
