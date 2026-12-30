import { RECENT_CAP, type RecentProject } from './project-templates';

export function sortRecent(list: RecentProject[]): RecentProject[] {
  return [...list]
    .sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.openedAt - a.openedAt)
    .slice(0, RECENT_CAP);
}
