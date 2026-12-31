import type { GitHubRoute } from '@dockflow/lib/github-route';

/** Short human label for a route (toolbar status, history tooltips). */
export function routeLabel(route: GitHubRoute): string {
  switch (route.kind) {
    case 'home':
      return 'Repositories';
    case 'notifications':
      return 'Notifications';
    case 'search':
      return route.query ? `Search: ${route.query}` : 'Search GitHub';
    case 'gists':
      return 'Gists';
    case 'gist':
      return `Gist ${route.id}`;
    case 'orgs':
      return 'Organizations';
    case 'org':
      return route.org;
    case 'profile':
      return `@${route.login}`;
    case 'account':
      return 'Account settings';
    case 'explore':
      return 'Explore GitHub';
    case 'projects':
      return route.repo ? `${route.repo} projects` : 'Projects';
    case 'project':
      return route.number ? `Project #${route.number}` : 'Project';
    case 'discussion':
      return `${route.repo} discussion #${route.number}`;
    case 'issue':
      return `${route.repo} #${route.number}`;
    case 'pull':
      return `${route.repo} PR #${route.number}`;
    case 'file':
      return `${route.repo}/${route.path}`;
    case 'repo':
      return route.tab === 'overview' ? route.repo : `${route.repo} · ${route.tab}`;
  }
}
