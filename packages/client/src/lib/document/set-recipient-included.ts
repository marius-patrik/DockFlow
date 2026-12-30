import type { RecipientTable } from './mailings';
import type { AddressListResult } from './mailings-recipients';
import { result } from './mailings-recipients-result';

export function setRecipientIncluded(
  table: RecipientTable,
  index: number,
  included: boolean,
): AddressListResult {
  if (index < 0 || index >= table.records.length) return result(table, [`unknown-record:${index}`]);
  return result({
    fields: table.fields,
    records: table.records,
    included: table.included.map((value, i) => (i === index ? included : value)),
  });
}
