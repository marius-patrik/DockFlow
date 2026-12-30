import type { RecipientTable } from './mailings';

export type RecipientSourceKind = 'new-list' | 'existing-list' | 'contacts';

export type ExistingListFormat =
  'csv' | 'tsv' | 'excel' | 'access' | 'outlook-contacts' | 'server' | 'unknown';

export interface RecipientSourcePlan {
  kind: RecipientSourceKind;
  format: ExistingListFormat;
  /** How the source reaches a RecipientTable. */
  route: 'type-new' | 'parse-text' | 'contacts' | 'server-convert' | 'refused';
  /** Named reason when route is server-convert or refused. */
  reason?: string;
}

export const FORMAT_BY_EXTENSION: Record<string, ExistingListFormat> = {
  csv: 'csv',
  tsv: 'tsv',
  txt: 'tsv',
  xls: 'excel',
  xlsx: 'excel',
  xlsm: 'excel',
  mdb: 'access',
  accdb: 'access',
  pst: 'outlook-contacts',
  ost: 'outlook-contacts',
};

export interface MergeContact {
  displayName?: string;
  givenName?: string;
  surname?: string;
  company?: string;
  email?: string;
  street?: string;
  city?: string;
  state?: string;
  postalCode?: string;
  country?: string;
}

export const CONTACT_FIELDS = [
  'FirstName',
  'LastName',
  'Company',
  'Address1',
  'City',
  'State',
  'PostalCode',
  'Country',
  'Email',
] as const;

export interface AddressListResult {
  table: RecipientTable;
  /** Named refusals; empty when the operation applied. */
  issues: string[];
}

export { planRecipientSource } from './plan-recipient-source';
