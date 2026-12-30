import type { GitHubRoute } from './github-route';
import type { GitHubRouteHistory } from './github-shell';

export function moveRouteHistory(
  history: GitHubRouteHistory,
  direction: -1 | 1,
): { history: GitHubRouteHistory; route: GitHubRoute | null } {
  const index = history.index + direction;
  const route = history.entries[index];
  if (!route) return { history, route: null };
  return { history: { entries: history.entries, index }, route };
}
