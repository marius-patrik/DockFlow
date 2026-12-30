/**
 * GitHub shell-integration pure logic (contract: .agents/notes/plans/github-client.md
 * §17): in-panel route history, per-account last-route persistence,
 * pasted-URL deep links, and context-bus rendering for issues/PRs/repos.
 * The component owns state/effects; everything decidable lives here.
 */

import { ignoreCaughtError } from '@/lib/caught-error/ignore-caught-error';
import { GITHUB_DOTCOM } from './github-enterprise';
import { type GitHubRepoTab, type GitHubRoute, parseGitHubUrl } from './github-route';
import { normalizeGithubHostname } from './normalize-github-hostname';

export interface GitHubRouteHistory {
  entries: GitHubRoute[];
  index: number;
}

export const GITHUB_HISTORY_CAP = 50;

function sameRoute(a: GitHubRoute, b: GitHubRoute): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}

export function initialRouteHistory(route: GitHubRoute): GitHubRouteHistory {
  return { entries: [route], index: 0 };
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

export function moveRouteHistory(
  history: GitHubRouteHistory,
  direction: -1 | 1,
): { history: GitHubRouteHistory; route: GitHubRoute | null } {
  const index = history.index + direction;
  const route = history.entries[index];
  if (!route) return { history, route: null };
  return { history: { entries: history.entries, index }, route };
}

export function canMoveRouteHistory(history: GitHubRouteHistory, direction: -1 | 1): boolean {
  return Boolean(history.entries[history.index + direction]);
}

/** Repository a route belongs to, when it has one. */
export function routeRepo(route: GitHubRoute): string | null {
  return 'repo' in route && route.repo ? route.repo : null;
}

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
      if (route.section === 'sessions') return 'Account settings · Sessions';
      if (route.section === 'security-log') return 'Account settings · Security log';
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

/** Scoped-mirror base key for the last route; the mirror appends the
 *  server+account scope, so one account on two servers keeps two
 *  last routes. On the serving origin the mirror key is the legacy
 *  `dockflow-github-last-route:<userId>` key, so nothing migrates. */
export const PERSISTED_ROUTE_STORAGE_KEY = 'dockflow-github-last-route';

const REPO_TABS = new Set<string>([
  'overview',
  'files',
  'branches',
  'commits',
  'tags',
  'issues',
  'pulls',
  'discussions',
  'wiki',
  'actions',
  'releases',
  'security',
  'projects',
  'insights',
  'packages',
  'settings',
]);

function isRepoName(value: unknown): value is string {
  return typeof value === 'string' && /^[^/\s]+\/[^/\s]+$/.test(value);
}

function isPositiveInt(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value > 0;
}

/** Validate a persisted route; anything malformed restores as null. */
export function parsePersistedRoute(raw: string | null): GitHubRoute | null {
  if (!raw) return null;
  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch (error) {
    ignoreCaughtError(
      'parse persisted route',
      error,
      'unparseable JSON is the invalid-input outcome',
    );
    return null;
  }
  if (!value || typeof value !== 'object') return null;
  const route = value as Record<string, unknown>;
  switch (route.kind) {
    case 'home':
    case 'notifications':
    case 'gists':
    case 'orgs':
      return { kind: route.kind };
    case 'account':
      // Junk sections drop to the plain account view, never a bad route.
      return route.section === 'sessions' || route.section === 'security-log'
        ? { kind: 'account', section: route.section }
        : { kind: 'account' };
    case 'explore':
      return {
        kind: 'explore',
        ...(typeof route.section === 'string' ? { section: route.section } : {}),
      };
    case 'search':
      return {
        kind: 'search',
        ...(typeof route.query === 'string' ? { query: route.query } : {}),
        ...(typeof route.type === 'string' ? { type: route.type } : {}),
      };
    case 'gist':
      return typeof route.id === 'string' && route.id ? { kind: 'gist', id: route.id } : null;
    case 'org':
      return typeof route.org === 'string' && route.org ? { kind: 'org', org: route.org } : null;
    case 'profile':
      return typeof route.login === 'string' && route.login
        ? { kind: 'profile', login: route.login }
        : null;
    case 'repo':
      return isRepoName(route.repo) && REPO_TABS.has(route.tab as string)
        ? { kind: 'repo', repo: route.repo, tab: route.tab as GitHubRepoTab }
        : null;
    case 'issue':
    case 'pull':
    case 'discussion':
      return isRepoName(route.repo) && isPositiveInt(route.number)
        ? { kind: route.kind, repo: route.repo, number: route.number }
        : null;
    case 'file':
      return isRepoName(route.repo) && typeof route.path === 'string' && route.path
        ? {
            kind: 'file',
            repo: route.repo,
            path: route.path,
            ...(typeof route.ref === 'string' && route.ref ? { ref: route.ref } : {}),
          }
        : null;
    case 'projects':
      return {
        kind: 'projects',
        ...(route.scope === 'viewer' || route.scope === 'owner' || route.scope === 'repo'
          ? { scope: route.scope }
          : {}),
        ...(typeof route.owner === 'string' && route.owner ? { owner: route.owner } : {}),
        ...(isRepoName(route.repo) ? { repo: route.repo } : {}),
      };
    case 'project':
      return {
        kind: 'project',
        ...(typeof route.id === 'string' && route.id ? { id: route.id } : {}),
        ...(typeof route.owner === 'string' && route.owner ? { owner: route.owner } : {}),
        ...(isPositiveInt(route.number) ? { number: route.number } : {}),
      };
    default:
      return null;
  }
}

/**
 * Deep link from pasted text: the first URL for the connected host
 * (github.com / gist.github.com, or the account's GHES hostname) anywhere
 * in the text routes in-app; anything else is not a deep link.
 */
export function extractGitHubRouteFromText(
  text: string,
  hostname?: string | null,
): GitHubRoute | null {
  let host = GITHUB_DOTCOM;
  try {
    host = normalizeGithubHostname(hostname ?? GITHUB_DOTCOM);
  } catch {
    host = GITHUB_DOTCOM;
  }
  const escaped = host.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const pattern =
    host === GITHUB_DOTCOM
      ? /https?:\/\/(?:www\.)?(?:gist\.)?github\.com[^\s<>"')\]]*/i
      : new RegExp(`https?://${escaped}(?=[/\\s<>"')\\]]|$)[^\\s<>"')\\]]*`, 'i');
  const match = text.match(pattern);
  if (!match) return null;
  // Trailing sentence punctuation is not part of the URL.
  return parseGitHubUrl(match[0].replace(/[.,;:!?]+$/, ''), host);
}

export interface GitHubThreadContextInput {
  kind: 'issue' | 'pull';
  repo: string;
  number: number;
  title: string;
  body: string;
  state: string;
  url: string;
  author: string | null;
  labels: string[];
  comments: Array<{ author: string | null; body: string }>;
  /** Pull requests only. */
  headRef?: string;
  baseRef?: string;
  changedFiles?: number;
  additions?: number;
  deletions?: number;
}

/** Canonical context-bus body for an issue/PR sent to Agent/Assistant/ACP. */
export function renderGitHubThreadContext(input: GitHubThreadContextInput): string {
  const lines = [
    `# ${input.repo} ${input.kind === 'pull' ? 'PR' : 'issue'} #${input.number}: ${input.title}`,
    '',
    `State: ${input.state}${input.author ? ` · Author: @${input.author}` : ''}${
      input.labels.length ? ` · Labels: ${input.labels.join(', ')}` : ''
    }`,
  ];
  if (input.kind === 'pull' && input.headRef && input.baseRef) {
    lines.push(
      `Branch: ${input.headRef} → ${input.baseRef}` +
        (input.changedFiles !== undefined
          ? ` · ${input.changedFiles} files (+${input.additions ?? 0}/−${input.deletions ?? 0})`
          : ''),
    );
  }
  lines.push(`URL: ${input.url}`, '', input.body.trim() || '(no description)');
  for (const comment of input.comments.slice(0, 50)) {
    lines.push('', `--- @${comment.author ?? 'unknown'} ---`, comment.body.trim());
  }
  return lines.join('\n');
}

export interface GitHubRepoContextInput {
  fullName: string;
  description: string | null;
  language: string | null;
  stars: number;
  openIssues: number;
  defaultBranch: string;
  url: string;
  readme: string | null;
}

/** Canonical context-bus body for a repository sent to Agent/Assistant/ACP. */
export function renderGitHubRepoContext(input: GitHubRepoContextInput): string {
  const lines = [
    `# ${input.fullName}`,
    '',
    input.description?.trim() || '(no description)',
    '',
    `Default branch: ${input.defaultBranch}` +
      (input.language ? ` · Language: ${input.language}` : '') +
      ` · ★ ${input.stars} · ${input.openIssues} open issues`,
    `URL: ${input.url}`,
  ];
  if (input.readme?.trim()) lines.push('', '## README', '', input.readme.trim());
  return lines.join('\n');
}
