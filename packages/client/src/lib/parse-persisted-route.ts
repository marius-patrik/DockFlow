import type { GitHubRepoTab, GitHubRoute } from '@dockflow/lib/github-route';
import { REPO_TABS } from '@dockflow/lib/github-shell';
import { ignoreCaughtError } from '@/lib/caught-error/ignore-caught-error';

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
    case 'account':
      return { kind: route.kind };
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
