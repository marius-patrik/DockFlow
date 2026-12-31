import type { RecentProject } from './project-templates';

/** Clear unpinned entries; pinned projects survive a clear. */
export function clearRecentProjects(list: RecentProject[]): RecentProject[] {
  return list.filter((item) => item.pinned);
}
