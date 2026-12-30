import type { RecipientTable } from './mailings';

export function sortRecipients(table: RecipientTable, field: string, descending = false): number[] {
  const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' });
  return table.records
    .map((_, i) => i)
    .sort(
      (a, b) =>
        collator.compare(table.records[a]?.[field] ?? '', table.records[b]?.[field] ?? '') *
        (descending ? -1 : 1),
    );
}
