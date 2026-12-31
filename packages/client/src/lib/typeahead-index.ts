import { foldDiacritics } from './fold-diacritics';

/** First label starting with `query` after `from`, wrapping once; -1 if none. */
export function typeaheadIndex(labels: string[], query: string, from = -1): number {
  const folded = foldDiacritics(query);
  if (!folded || !labels.length) return -1;
  for (let step = 1; step <= labels.length; step++) {
    const index = (from + step) % labels.length;
    if (foldDiacritics(labels[index] as string).startsWith(folded)) return index;
  }
  return -1;
}
