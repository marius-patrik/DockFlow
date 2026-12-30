import type { RecipientTable } from './mailings';
import type { AddressListResult } from './mailings-recipients';
import { result } from './mailings-recipients-result';

/** Move a column to a new position (0-based, clamped). */
export function moveAddressField(
  table: RecipientTable,
  field: string,
  toIndex: number,
): AddressListResult {
  const from = table.fields.indexOf(field);
  if (from === -1) return result(table, [`unknown-field:${field}`]);
  const fields = [...table.fields];
  fields.splice(from, 1);
  const to = Math.max(0, Math.min(fields.length, Math.floor(toIndex) || 0));
  fields.splice(to, 0, field);
  return result({ fields, records: table.records, included: table.included });
}
