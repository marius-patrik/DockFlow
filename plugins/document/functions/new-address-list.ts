import type { RecipientTable } from './mailings';
import { CONTACT_FIELDS } from './mailings-recipients';
import { normalizeRecipientTable } from './normalize-recipient-table';

/** A fresh typed list: canonical address fields, one blank record. */
export function newAddressList(fields: readonly string[] = CONTACT_FIELDS): RecipientTable {
  const names = [...new Set(fields.map((f) => f.trim()).filter(Boolean))].slice(0, 64);
  const use = names.length > 0 ? names : [...CONTACT_FIELDS];
  return normalizeRecipientTable({
    fields: use,
    records: [Object.fromEntries(use.map((field) => [field, '']))],
  });
}
