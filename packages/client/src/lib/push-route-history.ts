import type { GitHubRoute } from '@dockflow/lib/github-route';
import { GITHUB_HISTORY_CAP, type GitHubRouteHistory } from '@dockflow/lib/github-shell';

function sameRoute(a: GitHubRoute, b: GitHubRoute): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}

/** Push a route: forward entries truncate, repeats of the current route
 *  are a no-op, and the oldest entries fall off past the cap. */
export function pushRouteHistory(
  history: GitHubRouteHistory,
  route: GitHubRoute,
): GitHubRouteHistory {
  const current = history.entries[history.index];
  if (current && sameRoute(current, route)) return history;
  const entries = [...history.entries.slice(0, history.index + 1), route];
  const trimmed = entries.slice(-GITHUB_HISTORY_CAP);
  return { entries: trimmed, index: trimmed.length - 1 };
}
