import type { RecipientTable } from './mailings';

/** Find recipient: folded substring search across every field. */
export function findRecipient(table: RecipientTable, query: string): number[] {
  const needle = query.trim().toLowerCase();
  if (!needle) return table.records.map((_, i) => i);
  return table.records
    .map((record, i) => ({ record, i }))
    .filter(({ record }) =>
      table.fields.some((field) => (record[field] ?? '').toLowerCase().includes(needle)),
    )
    .map(({ i }) => i);
}
