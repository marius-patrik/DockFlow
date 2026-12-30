/**
 * GitHub URL -> in-app route parsing (contract: .agents/notes/plans/github-client.md).
 * Markdown links, notification subjects and pasted URLs for the connected
 * host (github.com or the account's GitHub Enterprise Server hostname,
 * slice 41) route inside the GitHub tab; anything unrecognised falls back
 * to Dockflow's Browser tab, never the external system browser. URLs for a
 * different host than the connected one never route in-app, so an
 * Enterprise link cannot silently open same-named github.com content.
 */

import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import {
  GITHUB_DOTCOM,
  githubSecurityLogUrl,
  githubSessionsUrl,
  githubWebOrigin,
  normalizeGithubHostname,
} from './github-enterprise';
import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import { GITHUB_DOTCOM, githubWebOrigin, normalizeGithubHostname } from './github-enterprise';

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

/** Connected host, normalised; junk input falls back to github.com. */
function connectedHost(hostname?: string | null): string {
  try {
    return normalizeGithubHostname(hostname ?? GITHUB_DOTCOM);
  } catch {
    return GITHUB_DOTCOM;
  }
}

/**
 * Parse a URL for the connected host into an in-app route: github.com
 * (plus api.github.com / gist.github.com) by default, or the account's
 * GHES hostname (web paths, `/api/v3/repos/...`, `/gist/...`) when given.
 */
export function parseGitHubUrl(raw: string, hostname?: string | null): GitHubRoute | null {
  let url: URL;
  try {
    url = new URL(raw);
  } catch (error) {
    ignoreCaughtError('parse github url', error, 'an unparseable URL is the invalid-input outcome');
    return null;
  }
  const host = connectedHost(hostname);
  const urlHost = url.port ? `${url.hostname}:${url.port}` : url.hostname;
  const parts = url.pathname.split('/').filter(Boolean).map(decodeURIComponent);
  const apiParts =
    host === GITHUB_DOTCOM && url.hostname === 'api.github.com'
      ? parts
      : host !== GITHUB_DOTCOM && urlHost === host && parts[0] === 'api' && parts[1] === 'v3'
        ? parts.slice(2)
        : null;
  if (apiParts) {
    // /repos/{owner}/{repo}/issues|pulls/{number}
    if (apiParts[0] === 'repos' && apiParts.length >= 3) {
      const repo = `${apiParts[1]}/${apiParts[2]}`;
      const number = Number(apiParts[4]);
      if (apiParts[3] === 'issues' && Number.isInteger(number) && number > 0)
        return { kind: 'issue', repo, number };
      if (apiParts[3] === 'pulls' && Number.isInteger(number) && number > 0)
        return { kind: 'pull', repo, number };
      return { kind: 'repo', repo, tab: 'overview' };
    }
    return null;
  }
  if (host !== GITHUB_DOTCOM && urlHost === host && parts[0] === 'gist') {
    // GHES gists live at HOST/gist/{user}/{id} (no gist subdomain).
    const id = parts[parts.length - 1];
    if (id && parts.length >= 3) return { kind: 'gist', id };
    if (id && parts.length === 2 && /^[0-9a-f]{16,}$/i.test(id)) return { kind: 'gist', id };
    return { kind: 'gists' };
  }
  if (host === GITHUB_DOTCOM && url.hostname === 'gist.github.com') {
    // /{user}/{id} (or bare /{id}); the id is the last path segment.
    const id = parts[parts.length - 1];
    if (id && parts.length >= 2) return { kind: 'gist', id };
    // Anonymous gists live at gist.github.com/{id}; a lone username is a list.
    if (id && /^[0-9a-f]{16,}$/i.test(id)) return { kind: 'gist', id };
    return { kind: 'gists' };
  }
  const webHosts = host === GITHUB_DOTCOM ? ['github.com', 'www.github.com'] : [host];
  if (!webHosts.includes(urlHost)) return null;
  if (parts.length === 1 && parts[0] === 'notifications') return { kind: 'notifications' };
  if (parts[0] === 'explore' || parts[0] === 'trending')
    return { kind: 'explore', section: 'trending' };
  if (parts[0] === 'topics')
    return parts[1]
      ? { kind: 'search', query: `topic:${parts[1]}`, type: 'repositories' }
      : { kind: 'explore', section: 'topics' };
  if (parts[0] === 'marketplace') return { kind: 'explore', section: 'marketplace' };
  // Account settings pages route to the in-app account view.
  // Sessions/security-log keep their section so the account view can
  // scroll to the web-only handoff instead of the keys section, and
  // never fall through to a bogus `settings/sessions` repository.
  if (parts[0] === 'settings' && (parts[1] === 'sessions' || parts[1] === 'security-log'))
    return { kind: 'account', section: parts[1] };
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
    return RESERVED_PROFILE_SEGMENTS.has(parts[0] ?? '')
      ? null
      : { kind: 'profile', login: parts[0] ?? '' };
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
      if (route.section === 'sessions') return githubSessionsUrl(host);
      if (route.section === 'security-log') return githubSecurityLogUrl(host);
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
