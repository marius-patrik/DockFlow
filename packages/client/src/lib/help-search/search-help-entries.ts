import { normalizeSearchText } from '@dockflow/lib/palette/normalize-search-text';
import { fuzzyScore } from '@/lib/palette/fuzzy-score';
import type { HelpSearchEntry } from './help-search-entry';

/**
 * Rank help entries for a palette query (UX phase 21, §16). Matching
 * is token-substring over title + body + keywords (diacritics-folded
 * via the palette normaliser), because fuzzy subsequence over long
 * bodies matches nonsense ("bug" inside an unrelated title). The
 * palette fuzzy score remains as a title-only fallback for typos.
 * Title hits outweigh keyword hits outweigh body hits, and shorter
 * titles win ties. An empty query returns nothing: help never floods
 * the palette's resting state.
 */
export function searchHelpEntries(
  entries: HelpSearchEntry[],
  query: string,
  limit = 6,
): HelpSearchEntry[] {
  const tokens = normalizeSearchText(query.trim()).split(/\s+/).filter(Boolean);
  if (tokens.length === 0) return [];
  return entries
    .map((entry) => {
      const title = normalizeSearchText(entry.title);
      const body = normalizeSearchText(entry.body);
      const keywords = normalizeSearchText(entry.keywords);
      const combined = `${title} ${body} ${keywords}`;
      if (tokens.every((token) => combined.includes(token))) {
        let score = -entry.title.length;
        for (const token of tokens) {
          if (title.startsWith(token)) score += 500;
          else if (title.includes(token)) score += 300;
          if (keywords.split(/\s+/).includes(token)) score += 200;
          else if (keywords.includes(token)) score += 100;
          if (body.includes(token)) score += 50;
        }
        return { entry, score };
      }
      const fuzzy = fuzzyScore(query.trim(), entry.title);
      return fuzzy === null ? null : { entry, score: fuzzy - 1000 };
    })
    .filter((scored): scored is { entry: HelpSearchEntry; score: number } => scored !== null)
    .sort((a, b) => b.score - a.score)
    .slice(0, Math.max(0, limit))
    .map((scored) => scored.entry);
}
