import { fuzzyScore } from './fuzzy-score';
import { SEARCH_CATALOGUE, type SearchEntry } from './workspaces-catalogue';

export function searchMenus(
  query: string,
  kind?: 'operator' | 'menu' | 'node',
): (SearchEntry & { score: number })[] {
  return SEARCH_CATALOGUE.filter((entry) => !kind || entry.kind === kind)
    .map((entry) => ({
      ...entry,
      score: Math.max(fuzzyScore(query, entry.label), fuzzyScore(query, entry.id)),
    }))
    .filter((entry) => entry.score >= 0)
    .sort((a, b) => b.score - a.score || a.label.localeCompare(b.label))
    .slice(0, 20);
}
