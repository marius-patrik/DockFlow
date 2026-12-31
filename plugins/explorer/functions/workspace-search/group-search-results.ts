import type { SearchMatchResult } from './search-options';

export interface SearchResultGroup {
  path: string;
  /** Filename-only hit (line null) sorts as its own group header. */
  filenameMatch: boolean;
  matches: SearchMatchResult[];
}

/** Group flat results by file, preserving first-seen file order. */
export function groupSearchResults(results: SearchMatchResult[]): SearchResultGroup[] {
  const groups = new Map<string, SearchResultGroup>();
  for (const result of results) {
    let group = groups.get(result.path);
    if (!group) {
      group = { path: result.path, filenameMatch: false, matches: [] };
      groups.set(result.path, group);
    }
    if (result.line === null) group.filenameMatch = true;
    else group.matches.push(result);
  }
  return [...groups.values()];
}
