import { normalizeSearchText } from '@dockflow/lib/palette/normalize-search-text';

/**
 * Filter a long help list (what's-new entries, docs corpus) by a typed
 * query (TODO row 51, §16). Every whitespace token must appear in the
 * item's searchable text, diacritics-folded so "pruzkumnik" finds
 * "Průzkumník". An empty query returns the list unchanged — the resting
 * state shows everything, order preserved.
 */
export function filterHelpList<T>(
  items: readonly T[],
  query: string,
  searchableText: (item: T) => string,
): T[] {
  const tokens = normalizeSearchText(query.trim()).split(/\s+/).filter(Boolean);
  if (tokens.length === 0) return [...items];
  return items.filter((item) => {
    const text = normalizeSearchText(searchableText(item));
    return tokens.every((token) => text.includes(token));
  });
}
