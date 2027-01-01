/**
 * Document §8 Mailings bar wiring helpers
 * (.agents/requirements/document-mailings.md): turn the bar's
 * sort/filter/duplicate controls into an `editRecipients` call and
 * find a recipient in the list. Pure and junk-tolerant; the bar owns
 * state, this owns which control values count as a real condition.
 */
import type { RecipientTable } from './mailings';
import {
  type EditFilterCondition,
  type EditRecipientsResult,
  editRecipients,
} from './mailings-edit';

export interface MailingsBarEditControls {
  /** Field to sort by; empty or unknown means keep list order. */
  sortField: string;
  sortDescending: boolean;
  conditions: EditFilterCondition[];
  excludeDuplicates: boolean;
}

/**
 * A condition counts only when its field exists and it carries a
 * value, unless the operator is blank/not-blank. Joiners survive on
 * the conditions that count, so AND/OR evaluates left to right over
 * exactly what the user filled in.
 */
export function applyMailingsBarEdit(
  table: RecipientTable,
  controls: MailingsBarEditControls,
): EditRecipientsResult {
  const conditions = controls.conditions.filter(
    (condition) =>
      table.fields.includes(condition.field) &&
      (condition.operator === 'blank' ||
        condition.operator === 'not-blank' ||
        (condition.value ?? '').trim() !== ''),
  );
  return editRecipients(table, {
    conditions,
    sort: table.fields.includes(controls.sortField)
      ? [{ field: controls.sortField, descending: controls.sortDescending }]
      : [],
    excludeDuplicates: controls.excludeDuplicates,
  });
}

const fold = (value: string) =>
  value
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');

/**
 * Find recipient in the list: folded substring search over every
 * field value, starting after `startAfter` and wrapping once, so
 * repeated finds walk the matches. Empty query or no match is null.
 */
export function findRecipient(
  table: RecipientTable,
  query: string,
  startAfter = -1,
): number | null {
  const needle = fold(typeof query === 'string' ? query : '');
  if (!needle || table.records.length === 0) return null;
  const start = Number.isFinite(startAfter) ? Math.floor(startAfter) : -1;
  for (let step = 1; step <= table.records.length; step++) {
    const index =
      (((start + step) % table.records.length) + table.records.length) % table.records.length;
    const record = table.records[index] ?? {};
    if (table.fields.some((field) => fold(record[field] ?? '').includes(needle))) return index;
  }
  return null;
}
