import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import {
  GITHUB_SEARCH_TYPES,
  type GitHubSearchType,
  MAX_SAVED_SEARCHES,
  type SavedGitHubSearch,
} from '@dockflow/lib/github-search';

/** Validate untrusted saved-search JSON (localStorage). */
export function parseSavedSearches(raw: string | null): SavedGitHubSearch[] {
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const seen = new Set<string>();
    const result: SavedGitHubSearch[] = [];
    for (const entry of parsed) {
      if (!entry || typeof entry !== 'object') continue;
      const { name, type, query } = entry as Record<string, unknown>;
      if (typeof name !== 'string' || typeof query !== 'string') continue;
      if (!(GITHUB_SEARCH_TYPES as readonly string[]).includes(type as string)) continue;
      const clean = {
        name: name.trim().slice(0, 80),
        type: type as GitHubSearchType,
        query: query.trim().slice(0, 256),
      };
      if (!clean.name || !clean.query) continue;
      const key = `${clean.type}:${clean.query.toLowerCase()}`;
      if (seen.has(key)) continue;
      seen.add(key);
      result.push(clean);
      if (result.length >= MAX_SAVED_SEARCHES) break;
    }
    return result;
  } catch (error) {
    ignoreCaughtError(
      'parse saved searches',
      error,
      'unparseable JSON is the invalid-input outcome',
    );
    return [];
  }
}
