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

/** Account sub-pages with their own deep link; sessions/security-log
 *  are web-only on GitHub (no user-token API), so they land on the
 *  in-app account sessions section that hands off to the host page. */
export type GitHubAccountSection = 'sessions' | 'security-log';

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
  | { kind: 'account'; section?: GitHubAccountSection | undefined }
  | { kind: 'explore'; section?: string | undefined }
  | {
      kind: 'projects';
      scope?: 'viewer' | 'owner' | 'repo' | undefined;
      owner?: string;
      repo?: string | undefined;
    }
  | { kind: 'project'; id?: string | undefined; owner?: string; number?: number | undefined };

export const RESERVED_PROFILE_SEGMENTS = new Set([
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

export const REPO_TABS: Record<string, GitHubRepoTab> = {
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
