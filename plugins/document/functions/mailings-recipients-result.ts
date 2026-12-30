import type { RecipientTable } from './mailings';
import type { AddressListResult } from './mailings-recipients';
import { normalizeRecipientTable } from './normalize-recipient-table';

export const result = (table: RecipientTable, issues: string[] = []): AddressListResult => ({
  table: normalizeRecipientTable(table),
  issues,
});
