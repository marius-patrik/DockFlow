import { normalizeSearchText } from '@dockflow/lib/palette/normalize-search-text';

/**
 * Fuzzy subsequence score for palette ranking. Higher is better; `null`
 * means the query is not a subsequence of the label at all. Exact and
 * prefix matches dominate, then word-boundary starts and consecutive
 * runs, so "set" finds "Settings" before "Reset layout".
 */
export function fuzzyScore(query: string, label: string): number | null {
  const needle = normalizeSearchText(query.trim());
  if (!needle) return 0;
  const haystack = normalizeSearchText(label);
  if (haystack === needle) return 1000;
  if (haystack.startsWith(needle)) return 800 - Math.min(haystack.length, 100);

  let score = 0;
  let haystackIndex = 0;
  let previousMatched = false;
  for (const character of needle) {
    const foundAt = haystack.indexOf(character, haystackIndex);
    if (foundAt === -1) return null;
    const atWordBoundary = foundAt === 0 || /[\s\-_/.:›]/.test(haystack[foundAt - 1] ?? '');
    if (atWordBoundary) score += 30;
    if (previousMatched && foundAt === haystackIndex) score += 20;
    score += 10;
    // Small penalty for gaps so tighter matches win.
    score -= Math.min(foundAt - haystackIndex, 10);
    previousMatched = true;
    haystackIndex = foundAt + 1;
  }
  // Prefer shorter labels on ties ("Git" over "GitHub notifications").
  return score - Math.min(haystack.length, 60) / 4;
}
