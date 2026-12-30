import type { GitHubSearchType } from '@dockflow/lib/github-search';

/**
 * Append the type qualifier GitHub search needs to split a shared
 * endpoint (issues/PRs share one, users/orgs share one). An explicit
 * qualifier the user typed always wins.
 */
export function buildSearchQuery(type: GitHubSearchType, query: string): string {
  const trimmed = query.trim();
  const has = (qualifier: string) => new RegExp(`(^|\\s)-?${qualifier}:`, 'i').test(trimmed);
  if ((type === 'issues' || type === 'pulls') && !has('type') && !has('is'))
    return `${trimmed} type:${type === 'issues' ? 'issue' : 'pr'}`;
  if (type === 'orgs' && !has('type')) return `${trimmed} type:org`;
  if (type === 'users' && !has('type')) return `${trimmed} type:user`;
  return trimmed;
}
