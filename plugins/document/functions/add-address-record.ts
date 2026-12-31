import type { RecipientTable } from './mailings';
import type { AddressListResult } from './mailings-recipients';
import { result } from './mailings-recipients-result';

export function addAddressRecord(
  table: RecipientTable,
  values: Record<string, string> = {},
): AddressListResult {
  const record = Object.fromEntries(table.fields.map((field) => [field, values[field] ?? '']));
  return result({
    fields: table.fields,
    records: [...table.records, record],
    included: [...table.included, true],
  });
}
