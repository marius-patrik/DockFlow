import type { RecipientTable } from './mailings';
import type { AddressListResult } from './mailings-recipients';
import { result } from './mailings-recipients-result';

export function addAddressField(table: RecipientTable, field: string): AddressListResult {
  const name = field.trim();
  if (!name) return result(table, ['empty-field-name']);
  if (table.fields.some((f) => f.toLowerCase() === name.toLowerCase()))
    return result(table, [`duplicate-field:${name}`]);
  return result({
    fields: [...table.fields, name],
    records: table.records.map((record) => ({ ...record, [name]: '' })),
    included: table.included,
  });
}
