import type { RecipientTable } from './mailings';
import type { AddressListResult } from './mailings-recipients';
import { result } from './mailings-recipients-result';

export function setAddressCell(
  table: RecipientTable,
  index: number,
  field: string,
  value: string,
): AddressListResult {
  if (!table.fields.includes(field)) return result(table, [`unknown-field:${field}`]);
  if (index < 0 || index >= table.records.length) return result(table, [`unknown-record:${index}`]);
  return result({
    fields: table.fields,
    records: table.records.map((record, i) =>
      i === index ? { ...record, [field]: value } : record,
    ),
    included: table.included,
  });
}
