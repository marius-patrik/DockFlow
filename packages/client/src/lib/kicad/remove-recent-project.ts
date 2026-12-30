import type { RecentProject } from './project-templates';

export function removeRecentProject(list: RecentProject[], path: string): RecentProject[] {
  return list.filter((item) => item.path !== path);
}
