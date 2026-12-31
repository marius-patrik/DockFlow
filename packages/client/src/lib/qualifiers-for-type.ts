import {
  type GitHubSearchType,
  SEARCH_QUALIFIERS,
  type SearchQualifierHelp,
} from '@dockflow/lib/github-search';

export function qualifiersForType(type: GitHubSearchType): SearchQualifierHelp[] {
  return SEARCH_QUALIFIERS.filter((entry) => entry.types === 'all' || entry.types.includes(type));
}
