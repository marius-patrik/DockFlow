import { frecencyBoost } from './frecency-boost';
import { fuzzyScore } from './fuzzy-score';
import type { PaletteUsage } from './palette-usage';

/**
 * Command-palette ranking (UX §2): fuzzy subsequence score plus the
 * bounded frecency boost, best first. An empty query scores every
 * item by frecency alone, so the resting palette suggests what this
 * user actually opens. Pure, so the 50-intent acceptance list in
 * `.dev/tests/unit/palette-intents.test.ts` ranks exactly as the UI does.
 */
export function rankPaletteItems<T>(
  items: readonly T[],
  query: string,
  usage: PaletteUsage,
  idOf: (item: T) => string,
  labelOf: (item: T) => string,
): T[] {
  return items
    .map((item) => {
      const fuzzy = fuzzyScore(query, labelOf(item));
      return {
        item,
        score: fuzzy === null ? null : fuzzy + frecencyBoost(usage[idOf(item)]),
      };
    })
    .filter((entry): entry is { item: T; score: number } => entry.score !== null)
    .sort(
      (a, b) =>
        b.score - a.score ||
        labelOf(a.item).localeCompare(labelOf(b.item), undefined, {
          sensitivity: 'base',
          numeric: true,
        }),
    )
    .map((entry) => entry.item);
}
