import type { GitHubRouteHistory } from '@dockflow/lib/github-shell';

export function canMoveRouteHistory(history: GitHubRouteHistory, direction: -1 | 1): boolean {
  return Boolean(history.entries[history.index + direction]);
}
