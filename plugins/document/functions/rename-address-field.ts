import type { RecipientTable } from './mailings';
import type { AddressListResult } from './mailings-recipients';
import { result } from './mailings-recipients-result';

export function renameAddressField(
  table: RecipientTable,
  field: string,
  next: string,
): AddressListResult {
  const name = next.trim();
  if (!table.fields.includes(field)) return result(table, [`unknown-field:${field}`]);
  if (!name) return result(table, ['empty-field-name']);
  if (name !== field && table.fields.some((f) => f.toLowerCase() === name.toLowerCase()))
    return result(table, [`duplicate-field:${name}`]);
  return result({
    fields: table.fields.map((f) => (f === field ? name : f)),
    records: table.records.map((record) =>
      Object.fromEntries(
        Object.entries(record).map(([key, value]) => [key === field ? name : key, value]),
      ),
    ),
    included: table.included,
  });
}
