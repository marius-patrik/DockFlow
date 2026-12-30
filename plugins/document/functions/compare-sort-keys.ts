import { sortDateValue } from './sort-date-value';
import { sortNumberValue } from './sort-number-value';
import { collator, type SortKeyType } from './sort-paragraphs';

/** Compare two sort keys; unparseable number/date keys sort last. */
export function compareSortKeys(a: string, b: string, type: SortKeyType): number {
  if (type === 'text') return collator.compare(a.trim(), b.trim());
  const value = type === 'number' ? sortNumberValue : sortDateValue;
  const va = value(a);
  const vb = value(b);
  if (va === null && vb === null) return collator.compare(a.trim(), b.trim());
  if (va === null) return 1;
  if (vb === null) return -1;
  return va - vb;
}
