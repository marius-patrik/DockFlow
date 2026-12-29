/**
 * Sort paragraphs / table rows (Word Home > Paragraph > Sort): text,
 * number or date keys, ascending/descending, optional header row that
 * stays put. Pure helpers shared by the editor action and unit tests;
 * the editor reorders the actual nodes by the returned indices.
 */

export type SortKeyType = 'text' | 'number' | 'date';
export type SortDirection = 'ascending' | 'descending';

export interface SortOptions {
  type: SortKeyType;
  direction: SortDirection;
  /** First entry is a header and does not move. */
  headerRow?: boolean;
}

export const SORT_KEY_TYPES: SortKeyType[] = ['text', 'number', 'date'];

/** Leading numeric value of a sort key ("12.5 kg" -> 12.5), else null. */
export function sortNumberValue(text: string): number | null {
  const match = /-?\d[\d\s.,]*/.exec(text.trim());
  if (!match) return null;
  // Accept both 1,234.5 and 1.234,5 / 1 234,5 groupings: the last
  // separator followed by 1-2 digits is the decimal separator.
  let raw = match[0].replace(/\s/g, '');
  const decimal = /[.,](\d{1,2})$/.exec(raw);
  if (decimal && raw.length > decimal[0].length) {
    raw = `${raw.slice(0, -decimal[0].length).replace(/[.,]/g, '')}.${decimal[1]}`;
  } else {
    raw = raw.replace(/,/g, '');
  }
  const value = Number(raw);
  return Number.isFinite(value) ? value : null;
}

/** Date value of a sort key (ISO, d.m.yyyy, m/d/yyyy), else null. */
export function sortDateValue(text: string): number | null {
  const trimmed = text.trim();
  const iso = /^(\d{4})-(\d{1,2})-(\d{1,2})/.exec(trimmed);
  if (iso) return Date.UTC(Number(iso[1]), Number(iso[2]) - 1, Number(iso[3]));
  const dotted = /^(\d{1,2})\.(\d{1,2})\.(\d{4})/.exec(trimmed);
  if (dotted) return Date.UTC(Number(dotted[3]), Number(dotted[2]) - 1, Number(dotted[1]));
  const slashed = /^(\d{1,2})\/(\d{1,2})\/(\d{4})/.exec(trimmed);
  if (slashed) return Date.UTC(Number(slashed[3]), Number(slashed[1]) - 1, Number(slashed[2]));
  const parsed = Date.parse(trimmed);
  return Number.isNaN(parsed) ? null : parsed;
}

const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' });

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
