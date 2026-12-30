import type { RecipientTable } from './mailings';
import type { AddressListResult } from './mailings-recipients';
import { result } from './mailings-recipients-result';

export function removeAddressRecord(table: RecipientTable, index: number): AddressListResult {
  if (index < 0 || index >= table.records.length) return result(table, [`unknown-record:${index}`]);
  return result({
    fields: table.fields,
    records: table.records.filter((_, i) => i !== index),
    included: table.included.filter((_, i) => i !== index),
  });
}
