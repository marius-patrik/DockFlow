import { editDistance } from './edit-distance';
import { COMMON_WORDS } from './part-01';

export function spellingSuggestions(word: string): string[] {
  const w = word.toLowerCase();
  return [...COMMON_WORDS]
    .map((c) => ({ c, d: editDistance(w, c) }))
    .filter((x) => x.d <= 2)
    .sort((a, b) => a.d - b.d || a.c.localeCompare(b.c))
    .slice(0, 5)
    .map((x) => x.c);
}
