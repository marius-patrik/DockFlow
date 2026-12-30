/**
 * Document §8 Mailings — Edit Recipient List
 * (.agents/requirements/document-mailings.md).
 * Pure and junk-tolerant: Word's Filter and Sort dialog over a
 * RecipientTable — the full operator set (equal / not equal / less /
 * greater / less-or-equal / greater-or-equal / blank / not blank /
 * contains / does-not-contain), conditions joined left-to-right with
 * AND/OR as Word evaluates them, sort by up to three keys, duplicate
 * groups with keep-first exclusion, and applying the edit so the
 * merge follows the edited order with filtered-out records unchecked.
 */
import { findDuplicates, type RecipientTable } from './mailings';

export const EDIT_FILTER_OPERATORS = [
  'equals',
  'not-equals',
  'less-than',
  'greater-than',
  'less-or-equal',
  'greater-or-equal',
  'blank',
  'not-blank',
  'contains',
  'not-contains',
] as const;

export type EditFilterOperator = (typeof EDIT_FILTER_OPERATORS)[number];

export interface EditFilterCondition {
  field: string;
  operator: EditFilterOperator;
  value?: string | undefined;
  /** How this condition joins the result so far; ignored on the first. */
  join?: 'and' | 'or' | undefined;
}

export interface EditSortKey {
  field: string;
  descending?: boolean | undefined;
}

export interface EditRecipientsOptions {
  conditions?: EditFilterCondition[] | undefined;
  /** Up to three keys, Word's Sort by / Then by / Then by. */
  sort?: EditSortKey[] | undefined;
  /** Uncheck every duplicate after the first occurrence. */
  excludeDuplicates?: boolean | undefined;
}

export interface EditRecipientsResult {
  /** Original indices in edited (sorted) order, matching records only. */
  view: number[];
  /** Indices filtered out by the conditions. */
  filteredOut: number[];
  /** Duplicate groups over the whole table (original indices). */
  duplicates: number[][];
  /** Indices unchecked as later duplicates (empty unless requested). */
  excludedDuplicates: number[];
  /**
   * The edited table: records in sorted order, included = previously
   * included AND matching AND not an excluded duplicate, so a merge
   * over it follows the Edit Recipient List result.
   */
  table: RecipientTable;
}

const fold = (value: string) => value.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();

const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' });

/** Numeric when both sides parse as numbers, else folded collation. */
function compare(cell: string, value: string): number {
  const a = Number(cell.replace(',', '.'));
  const b = Number(value.replace(',', '.'));
  if (cell.trim() !== '' && value.trim() !== '' && Number.isFinite(a) && Number.isFinite(b))
    return a < b ? -1 : a > b ? 1 : 0;
  return collator.compare(fold(cell), fold(value));
}

function matchesCondition(record: Record<string, string>, condition: EditFilterCondition): boolean {
  const cell = record[condition.field] ?? '';
  const value = condition.value ?? '';
  switch (condition.operator) {
    case 'equals':
      return compare(cell, value) === 0;
    case 'not-equals':
      return compare(cell, value) !== 0;
    case 'less-than':
      return compare(cell, value) < 0;
    case 'greater-than':
      return compare(cell, value) > 0;
    case 'less-or-equal':
      return compare(cell, value) <= 0;
    case 'greater-or-equal':
      return compare(cell, value) >= 0;
    case 'blank':
      return cell.trim() === '';
    case 'not-blank':
      return cell.trim() !== '';
    case 'contains':
      return fold(cell).includes(fold(value));
    case 'not-contains':
      return !fold(cell).includes(fold(value));
  }
}

/** Word evaluates filter conditions left to right, no precedence. */
export function matchesEditFilter(
  record: Record<string, string>,
  conditions: EditFilterCondition[],
): boolean {
  let result: boolean | null = null;
  for (const condition of conditions) {
    const hit = matchesCondition(record, condition);
    result = result === null ? hit : condition.join === 'or' ? result || hit : result && hit;
  }
  return result ?? true;
}

/** Stable multi-key sort of original indices (max three keys). */
export function sortRecipientsBy(table: RecipientTable, keys: EditSortKey[]): number[] {
  const usable = keys.filter((key) => table.fields.includes(key.field)).slice(0, 3);
  return table.records
    .map((_, i) => i)
    .sort((a, b) => {
      for (const key of usable) {
        const order = compare(
          table.records[a]?.[key.field] ?? '',
          table.records[b]?.[key.field] ?? '',
        );
        if (order !== 0) return key.descending ? -order : order;
      }
      return a - b;
    });
}

export function editRecipients(
  table: RecipientTable,
  options: EditRecipientsOptions = {},
): EditRecipientsResult {
  const conditions = (options.conditions ?? []).filter((c) => table.fields.includes(c.field));
  const order = sortRecipientsBy(table, options.sort ?? []);
  const view: number[] = [];
  const filteredOut: number[] = [];
  for (const i of order) {
    if (matchesEditFilter(table.records[i] ?? {}, conditions)) view.push(i);
    else filteredOut.push(i);
  }
  const duplicates = findDuplicates(table);
  const excludedDuplicates = options.excludeDuplicates
    ? duplicates.flatMap((group) => group.slice(1)).sort((a, b) => a - b)
    : [];
  const excluded = new Set(excludedDuplicates);
  const matching = new Set(view);
  return {
    view,
    filteredOut,
    duplicates,
    excludedDuplicates,
    table: {
      fields: table.fields,
      records: order.map((i) => table.records[i] ?? {}),
      included: order.map(
        (i) => table.included[i] !== false && matching.has(i) && !excluded.has(i),
      ),
    },
  };
}
