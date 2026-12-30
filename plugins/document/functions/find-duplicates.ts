import type { RecipientTable } from './mailings';
import { fold } from './mailings-fold';

export function findDuplicates(table: RecipientTable): number[][] {
  const seen = new Map<string, number[]>();
  table.records.forEach((record, i) => {
    const key = table.fields.map((f) => fold(record[f] ?? '')).join('|');
    seen.set(key, [...(seen.get(key) ?? []), i]);
  });
  return [...seen.values()].filter((group) => group.length > 1);
}
