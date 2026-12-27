/**
 * GitHub URL -> in-app route parsing (contract: docs/plans/github-client.md).
 * Markdown links, notification subjects and pasted github.com URLs route
 * inside the GitHub tab; anything unrecognised falls back to Dockflow's
 * Browser tab, never the external system browser.
 */

export type GitHubRepoTab =
  | 'overview'
  | 'files'
  | 'branches'
  | 'commits'
  | 'tags'
  | 'issues'
  | 'pulls'
  | 'discussions'
  | 'wiki'
  | 'actions'
  | 'releases'
  | 'security'
  | 'projects'
  | 'insights'
  | 'packages'
  | 'settings';

export type GitHubRoute =
  | { kind: 'home' }
  | { kind: 'repo'; repo: string; tab: GitHubRepoTab }
  | { kind: 'issue'; repo: string; number: number }
  | { kind: 'pull'; repo: string; number: number }
  | {
      kind: 'file';
      repo: string;
      path: string;
      ref?: string | undefined;
      line?: number | undefined;
      highlight?: string | undefined;
    }
  | { kind: 'notifications' }
  | { kind: 'search'; query?: string | undefined; type?: string | undefined }
  | { kind: 'gists' }
  | { kind: 'gist'; id: string }
  | { kind: 'orgs' }
  | { kind: 'org'; org: string }
  | { kind: 'discussion'; repo: string; number: number }
  | { kind: 'profile'; login: string }
  | { kind: 'account' }
  | { kind: 'explore'; section?: string | undefined }
  | {
      kind: 'projects';
      scope?: 'viewer' | 'owner' | 'repo' | undefined;
      owner?: string;
      repo?: string | undefined;
    }
  | { kind: 'project'; id?: string | undefined; owner?: string; number?: number | undefined };

const RESERVED_PROFILE_SEGMENTS = new Set([
  'about',
  'account',
  'apps',
  'codespaces',
  'collections',
  'dashboard',
  'events',
  'explore',
  'features',
  'issues',
  'join',
  'login',
  'logout',
  'marketplace',
  'new',
  'notifications',
  'orgs',
  'pricing',
  'pulls',
  'search',
  'settings',
  'sponsors',
  'stars',
  'topics',
  'trending',
]);

const REPO_TABS: Record<string, GitHubRepoTab> = {
  '': 'overview',
  tree: 'files',
  blob: 'files',
  branches: 'branches',
  commits: 'commits',
  tags: 'tags',
  issues: 'issues',
  pulls: 'pulls',
  discussions: 'discussions',
  wiki: 'wiki',
  actions: 'actions',
  releases: 'releases',
  security: 'security',
  projects: 'projects',
  insights: 'insights',
  pulse: 'insights',
  graphs: 'insights',
  network: 'insights',
  packages: 'packages',
  settings: 'settings',
};

/** Parse a github.com (or api.github.com) URL into an in-app route. */
export function parseGitHubUrl(raw: string): GitHubRoute | null {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return null;
  }
  const parts = url.pathname.split('/').filter(Boolean).map(decodeURIComponent);
  if (url.hostname === 'api.github.com') {
    // /repos/{owner}/{repo}/issues|pulls/{number}
    if (parts[0] === 'repos' && parts.length >= 3) {
      const repo = `${parts[1]}/${parts[2]}`;
      const number = Number(parts[4]);
      if (parts[3] === 'issues' && Number.isInteger(number) && number > 0)
        return { kind: 'issue', repo, number };
      if (parts[3] === 'pulls' && Number.isInteger(number) && number > 0)
        return { kind: 'pull', repo, number };
      return { kind: 'repo', repo, tab: 'overview' };
    }
    return null;
  }
  if (url.hostname === 'gist.github.com') {
    // /{user}/{id} (or bare /{id}); the id is the last path segment.
    const id = parts[parts.length - 1];
    if (id && parts.length >= 2) return { kind: 'gist', id };
    // Anonymous gists live at gist.github.com/{id}; a lone username is a list.
    if (id && /^[0-9a-f]{16,}$/i.test(id)) return { kind: 'gist', id };
    return { kind: 'gists' };
  }
  if (url.hostname !== 'github.com' && url.hostname !== 'www.github.com') return null;
  if (parts.length === 1 && parts[0] === 'notifications') return { kind: 'notifications' };
  if (parts[0] === 'explore' || parts[0] === 'trending')
    return { kind: 'explore', section: 'trending' };
  if (parts[0] === 'topics')
    return parts[1]
      ? { kind: 'search', query: `topic:${parts[1]}`, type: 'repositories' }
      : { kind: 'explore', section: 'topics' };
  if (parts[0] === 'marketplace') return { kind: 'explore', section: 'marketplace' };
  // Account settings pages route to the in-app account view.
  if (
    parts[0] === 'settings' &&
    ['keys', 'emails', 'blocked_users', 'sponsors', 'profile'].includes(parts[1] ?? '')
  )
    return { kind: 'account' };
  if (parts.length === 1 && parts[0] === 'search')
    return {
      kind: 'search',
      query: url.searchParams.get('q') ?? undefined,
      type: url.searchParams.get('type') ?? undefined,
    };
  if (parts[0] === 'gists') {
    // github.com/gists is not a real page, but pasted links use it; a
    // trailing segment is treated as a gist id.
    return parts[1] ? { kind: 'gist', id: parts[1] } : { kind: 'gists' };
  }
  // Project URLs: /users/<login>/projects/<n>, /orgs/<org>/projects/<n>,
  // and the list forms without a number.
  if ((parts[0] === 'users' || parts[0] === 'orgs') && parts[1] && parts[2] === 'projects') {
    const number = Number(parts[3]);
    if (Number.isInteger(number) && number > 0) return { kind: 'project', owner: parts[1], number };
    return { kind: 'projects', scope: 'owner', owner: parts[1] };
  }
  if (parts[0] === 'orgs' && parts[1]) return { kind: 'org', org: parts[1] };
  if (parts.length === 1 && parts[0] === 'orgs') return { kind: 'orgs' };
  // A lone segment is a user profile, unless it is a reserved GitHub path.
  if (parts.length === 1)
    return RESERVED_PROFILE_SEGMENTS.has(parts[0]) ? null : { kind: 'profile', login: parts[0] };
  if (parts.length < 2) return null;
  const repo = `${parts[0]}/${parts[1]}`;
  const section = parts[2] ?? '';
  const number = Number(parts[3]);
  if (section === 'issues' && Number.isInteger(number) && number > 0)
    return { kind: 'issue', repo, number };
  if (section === 'pull' && Number.isInteger(number) && number > 0)
    return { kind: 'pull', repo, number };
  if (section === 'discussions' && Number.isInteger(number) && number > 0)
    return { kind: 'discussion', repo, number };
  if (section === 'blob' && parts.length >= 5) {
    const lineMatch = /^#L(\d+)/.exec(url.hash);
    const line = lineMatch ? Number(lineMatch[1]) : undefined;
    return {
      kind: 'file',
      repo,
      ref: parts[3],
      path: parts.slice(4).join('/'),
      ...(line && line > 0 ? { line } : {}),
    };
  }
  if (section === 'tree' && parts.length >= 4) return { kind: 'repo', repo, tab: 'files' };
  const tab = REPO_TABS[section];
  if (tab) return { kind: 'repo', repo, tab };
  return { kind: 'repo', repo, tab: 'overview' };
}

/** Canonical github.com URL for a route (copy / browser-tab handoff). */
export function gitHubRouteUrl(route: GitHubRoute): string {
  switch (route.kind) {
    case 'home':
      return 'https://github.com';
    case 'notifications':
      return 'https://github.com/notifications';
    case 'search': {
      const params = new URLSearchParams();
      if (route.query) params.set('q', route.query);
      if (route.type) params.set('type', route.type);
      const suffix = params.toString();
      return `https://github.com/search${suffix ? `?${suffix}` : ''}`;
    }
    case 'gists':
      return 'https://gist.github.com';
    case 'gist':
      return `https://gist.github.com/${route.id}`;
    case 'orgs':
      return 'https://github.com/settings/organizations';
    case 'org':
      return `https://github.com/orgs/${route.org}`;
    case 'profile':
      return `https://github.com/${route.login}`;
    case 'account':
      return 'https://github.com/settings/keys';
    case 'explore':
      return route.section === 'marketplace'
        ? 'https://github.com/marketplace'
        : route.section === 'topics'
          ? 'https://github.com/topics'
          : 'https://github.com/explore';
    case 'projects':
      return route.owner
        ? `https://github.com/orgs/${route.owner}/projects`
        : 'https://github.com/projects';
    case 'project':
      return route.owner && route.number
        ? `https://github.com/orgs/${route.owner}/projects/${route.number}`
        : 'https://github.com/projects';
    case 'discussion':
      return `https://github.com/${route.repo}/discussions/${route.number}`;
    case 'issue':
      return `https://github.com/${route.repo}/issues/${route.number}`;
    case 'pull':
      return `https://github.com/${route.repo}/pull/${route.number}`;
    case 'file':
      return `https://github.com/${route.repo}/blob/${route.ref ?? 'HEAD'}/${route.path}${route.line ? `#L${route.line}` : ''}`;
    case 'repo': {
      const suffix =
        route.tab === 'overview'
          ? ''
          : route.tab === 'files'
            ? ''
            : route.tab === 'pulls'
              ? '/pulls'
              : `/${route.tab}`;
      return `https://github.com/${route.repo}${suffix}`;
    }
  }
}
