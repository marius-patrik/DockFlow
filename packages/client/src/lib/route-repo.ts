import type { GitHubRoute } from '@dockflow/lib/github-route';

/** Repository a route belongs to, when it has one. */
export function routeRepo(route: GitHubRoute): string | null {
  return 'repo' in route && route.repo ? route.repo : null;
}
