import type { RecentProject } from './project-templates';

export function recentProjectSummary(list: RecentProject[]): {
  total: number;
  pinned: number;
  missing: number;
} {
  return {
    total: list.length,
    pinned: list.filter((entry) => entry.pinned).length,
    missing: list.filter((entry) => entry.missing).length,
  };
}
