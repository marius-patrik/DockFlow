import { compareSortKeys } from './compare-sort-keys';
import type { SortOptions } from './sort-paragraphs';

/**
 * Indices of `keys` in sorted order (stable for equal keys). With
 * `headerRow`, index 0 stays first and the rest sort among themselves.
 */
export function sortIndices(keys: string[], options: SortOptions): number[] {
  const start = options.headerRow && keys.length > 1 ? 1 : 0;
  const rest = keys
    .slice(start)
    .map((key, offset) => ({ key, index: start + offset }))
    .sort((a, b) => {
      const compared = compareSortKeys(a.key, b.key, options.type);
      if (compared !== 0) {
        return options.direction === 'descending' ? -compared : compared;
      }
      return a.index - b.index;
    })
    .map((entry) => entry.index);
  return start ? [0, ...rest] : rest;
}
