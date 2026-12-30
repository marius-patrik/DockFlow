import { fold } from './project-home-fold';
import type { RecentProject } from './project-templates';

export function searchRecentProjects(list: RecentProject[], query: string): RecentProject[] {
  const needle = fold(query.trim());
  if (!needle) return list;
  return list.filter(
    (entry) => fold(entry.name).includes(needle) || fold(entry.path).includes(needle),
  );
}
