import type { RecipientFilter, RecipientTable } from './mailings';
import { fold } from './mailings-fold';

function matches(record: Record<string, string>, filter: RecipientFilter): boolean {
  const cell = fold(record[filter.field] ?? '');
  const value = fold(filter.value);
  switch (filter.operator) {
    case 'equals':
      return cell === value;
    case 'not-equals':
      return cell !== value;
    case 'contains':
      return cell.includes(value);
    case 'blank':
      return cell === '';
    case 'not-blank':
      return cell !== '';
  }
}

export function filterRecipients(
  table: RecipientTable,
  filters: RecipientFilter[],
  join: 'and' | 'or' = 'and',
): number[] {
  return table.records
    .map((record, i) => ({ record, i }))
    .filter(({ record }) =>
      filters.length === 0
        ? true
        : join === 'and'
          ? filters.every((f) => matches(record, f))
          : filters.some((f) => matches(record, f)),
    )
    .map(({ i }) => i);
}
