import { MAX_SAVED_SEARCHES, type SavedGitHubSearch } from '@dockflow/lib/github-search';

export function upsertSavedSearch(
  saved: SavedGitHubSearch[],
  next: SavedGitHubSearch,
): SavedGitHubSearch[] {
  const key = `${next.type}:${next.query.trim().toLowerCase()}`;
  return [
    { ...next, name: next.name.trim().slice(0, 80), query: next.query.trim().slice(0, 256) },
    ...saved.filter((entry) => `${entry.type}:${entry.query.trim().toLowerCase()}` !== key),
  ].slice(0, MAX_SAVED_SEARCHES);
}
