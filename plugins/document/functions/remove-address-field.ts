import type { RecipientTable } from './mailings';
import type { AddressListResult } from './mailings-recipients';
import { result } from './mailings-recipients-result';

export function removeAddressField(table: RecipientTable, field: string): AddressListResult {
  if (!table.fields.includes(field)) return result(table, [`unknown-field:${field}`]);
  if (table.fields.length === 1) return result(table, ['last-field']);
  return result({
    fields: table.fields.filter((f) => f !== field),
    records: table.records.map((record) =>
      Object.fromEntries(Object.entries(record).filter(([key]) => key !== field)),
    ),
    included: table.included,
  });
}
