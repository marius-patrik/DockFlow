import { GITHUB_DOTCOM } from '@dockflow/lib/github-enterprise';
import type { GitHubRoute } from '@dockflow/lib/github-route';
import { connectedHost } from './github-route-connected-host';
import { githubWebOrigin } from './github-web-origin';

/** Canonical URL for a route on the connected host (copy / browser tab). */
export function gitHubRouteUrl(route: GitHubRoute, hostname?: string | null): string {
  const host = connectedHost(hostname);
  const origin = githubWebOrigin(host);
  switch (route.kind) {
    case 'home':
      return origin;
    case 'notifications':
      return `${origin}/notifications`;
    case 'search': {
      const params = new URLSearchParams();
      if (route.query) params.set('q', route.query);
      if (route.type) params.set('type', route.type);
      const suffix = params.toString();
      return `${origin}/search${suffix ? `?${suffix}` : ''}`;
    }
    case 'gists':
      return host === GITHUB_DOTCOM ? 'https://gist.github.com' : `${origin}/gist`;
    case 'gist':
      return host === GITHUB_DOTCOM
        ? `https://gist.github.com/${route.id}`
        : `${origin}/gist/${route.id}`;
    case 'orgs':
      return `${origin}/settings/organizations`;
    case 'org':
      return `${origin}/orgs/${route.org}`;
    case 'profile':
      return `${origin}/${route.login}`;
    case 'account':
      return `${origin}/settings/keys`;
    case 'explore':
      return route.section === 'marketplace'
        ? `${origin}/marketplace`
        : route.section === 'topics'
          ? `${origin}/topics`
          : `${origin}/explore`;
    case 'projects':
      return route.owner ? `${origin}/orgs/${route.owner}/projects` : `${origin}/projects`;
    case 'project':
      return route.owner && route.number
        ? `${origin}/orgs/${route.owner}/projects/${route.number}`
        : `${origin}/projects`;
    case 'discussion':
      return `${origin}/${route.repo}/discussions/${route.number}`;
    case 'issue':
      return `${origin}/${route.repo}/issues/${route.number}`;
    case 'pull':
      return `${origin}/${route.repo}/pull/${route.number}`;
    case 'file':
      return `${origin}/${route.repo}/blob/${route.ref ?? 'HEAD'}/${route.path}${route.line ? `#L${route.line}` : ''}`;
    case 'repo': {
      const suffix =
        route.tab === 'overview'
          ? ''
          : route.tab === 'files'
            ? ''
            : route.tab === 'pulls'
              ? '/pulls'
              : `/${route.tab}`;
      return `${origin}/${route.repo}${suffix}`;
    }
  }
}
