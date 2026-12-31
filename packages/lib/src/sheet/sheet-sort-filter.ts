/**
 * Sort & Filter + Data Tools engine (.agents/requirements/sheet-sort-filter.md).
 * Pure functions over SheetWorkbook; procedures run them server-side.
 */

export type SheetSortOrder = 'asc' | 'desc';

export interface SheetSortLevel {
  /** Column offset inside the range (rows) or row offset (left-to-right). */
  index: number;
  order?: SheetSortOrder | undefined;
  sortBy?: 'values' | 'cellColor' | 'fontColor' | undefined;
  /** Custom order list name ('weekdays' | 'months') or explicit entries. */
  customList?: string | string[] | undefined;
  /** Colour to bring first when sorting by colour. */
  color?: string | undefined;
}

export type SheetFilterKind =
  | 'values'
  | 'contains'
  | 'beginsWith'
  | 'endsWith'
  | 'equals'
  | 'notEquals'
  | 'greaterThan'
  | 'lessThan'
  | 'between'
  | 'top10'
  | 'aboveAverage'
  | 'belowAverage'
  | 'blanks'
  | 'nonBlanks'
  | 'cellColor';

export interface SheetFilterCriteria {
  column: number;
  kind: SheetFilterKind;
  values?: (string | number | boolean)[] | undefined;
  value?: string | number | undefined;
  value2?: number | undefined;
}

export const WEEKDAY_LIST = [
  'Sunday',
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
];

export const MONTH_LIST = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

export interface SheetCustomList {
  name: string;
  entries: string[];
}

export interface SortOptions {
  sheetName?: string | undefined;
  range: string;
  levels: SheetSortLevel[];
  hasHeaders?: boolean | undefined;
  caseSensitive?: boolean | undefined;
  orientation?: 'topToBottom' | 'leftToRight' | undefined;
}

export { applyFilter } from '@dockflow/lib/sheet/apply-filter';
export { clearFilter } from '@dockflow/lib/sheet/clear-filter';
export { removeDuplicates } from '@dockflow/lib/sheet/remove-duplicates';
export { setAutoFilter } from '@dockflow/lib/sheet/set-auto-filter';
export { sortRange } from '@dockflow/lib/sheet/sort-range';
export { textToColumns } from '@dockflow/lib/sheet/text-to-columns';
