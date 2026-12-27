import { normalizeSearchText } from '../palette/normalize-search-text';

/** Normalised query split into tokens; multi-token queries narrow (AND). */
export function queryTokens(query: string): string[] {
  return normalizeSearchText(query).split(/\s+/).filter(Boolean);
}
