export type SortKeyType = 'text' | 'number' | 'date';

export type SortDirection = 'ascending' | 'descending';

export interface SortOptions {
  type: SortKeyType;
  direction: SortDirection;
  /** First entry is a header and does not move. */
  headerRow?: boolean;
}

export const SORT_KEY_TYPES: SortKeyType[] = ['text', 'number', 'date'];

export const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' });
export { sortIndices } from './sort-indices';
