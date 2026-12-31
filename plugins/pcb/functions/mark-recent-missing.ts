import type { RecentProject } from './project-templates';

export function markRecentMissing(list: RecentProject[], existingPaths: string[]): RecentProject[] {
  const existing = new Set(existingPaths);
  return list.map((item) => ({ ...item, missing: !existing.has(item.path) }));
}
