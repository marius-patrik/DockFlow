import type { GitHubRoute } from '@dockflow/lib/github-route';
import type { GitHubRouteHistory } from '@dockflow/lib/github-shell';

export function initialRouteHistory(route: GitHubRoute): GitHubRouteHistory {
  return { entries: [route], index: 0 };
}
