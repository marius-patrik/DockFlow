import type { GitHubRoute } from './github-route';
import type { GitHubRouteHistory } from './github-shell';

export function initialRouteHistory(route: GitHubRoute): GitHubRouteHistory {
  return { entries: [route], index: 0 };
}
