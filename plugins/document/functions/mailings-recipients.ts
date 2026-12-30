/**
 * Document §8 Mailings recipient sources + address-list editor engine.
 * Pure functions over the RecipientTable in `mailings.ts`: selecting
 * recipients (type a new list, an existing list, or contacts),
 * classifying existing-list sources, converting contacts, and the
 * new-address-list editor operations (add/remove/rename/reorder
 * columns, add/remove records, edit cells, include/exclude).
 * Binary sources (Excel/Access) are named server-conversion routes,
 * never silently parsed in the client; unknown sources refuse by
 * name. Panel/dialog wiring and the server conversion itself remain
 * separate checklist work.
 */
import { normalizeRecipientTable, parseRecipientText, type RecipientTable } from './mailings';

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

const FORMAT_BY_EXTENSION: Record<string, ExistingListFormat> = {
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

/** Classify an existing-list file name into a merge data source. */
export function classifyExistingList(fileName: string): RecipientSourcePlan {
  const extension = fileName.trim().toLowerCase().split('.').pop() ?? '';
  const format = FORMAT_BY_EXTENSION[extension] ?? 'unknown';
  if (format === 'csv' || format === 'tsv')
    return { kind: 'existing-list', format, route: 'parse-text' };
  if (format === 'outlook-contacts')
    return {
      kind: 'existing-list',
      format,
      route: 'contacts',
      reason: 'Outlook stores are read through the contacts source, not as files.',
    };
  if (format === 'excel' || format === 'access')
    return {
      kind: 'existing-list',
      format,
      route: 'server-convert',
      reason: `${format === 'excel' ? 'Excel' : 'Access'} lists convert on the server to a recipient table; the client never parses the binary format.`,
    };
  return {
    kind: 'existing-list',
    format,
    route: 'refused',
    reason: `Unsupported recipient list "${fileName}": use CSV/TSV, Excel, Access, contacts, or a server data source.`,
  };
}

/** Plan for the three Select Recipients choices. */
export function planRecipientSource(kind: RecipientSourceKind, fileName = ''): RecipientSourcePlan {
  if (kind === 'new-list') return { kind, format: 'unknown', route: 'type-new' };
  if (kind === 'contacts') return { kind, format: 'outlook-contacts', route: 'contacts' };
  return classifyExistingList(fileName);
}

/** Parse an existing CSV/TSV list; other routes refuse by name. */
export function recipientTableFromExistingList(
  fileName: string,
  text: string,
): { table: RecipientTable | null; plan: RecipientSourcePlan } {
  const plan = classifyExistingList(fileName);
  if (plan.route !== 'parse-text') return { table: null, plan };
  return { table: parseRecipientText(text), plan };
}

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

const clean = (value: unknown): string =>
  typeof value === 'string' ? value.trim().slice(0, 500) : '';

/** Contacts source: contact records become a recipient table. */
export function contactsToRecipientTable(contacts: unknown): RecipientTable {
  const list = Array.isArray(contacts) ? contacts : [];
  const records = list.slice(0, 5000).map((raw) => {
    const contact = (raw ?? {}) as Record<string, unknown>;
    const display = clean(contact.displayName).split(/\s+/).filter(Boolean);
    return {
      FirstName: clean(contact.givenName) || display[0] || '',
      LastName: clean(contact.surname) || display.slice(1).join(' '),
      Company: clean(contact.company),
      Address1: clean(contact.street),
      City: clean(contact.city),
      State: clean(contact.state),
      PostalCode: clean(contact.postalCode),
      Country: clean(contact.country),
      Email: clean(contact.email),
    };
  });
  return normalizeRecipientTable({ fields: [...CONTACT_FIELDS], records });
}

/** A fresh typed list: canonical address fields, one blank record. */
export function newAddressList(fields: readonly string[] = CONTACT_FIELDS): RecipientTable {
  const names = [...new Set(fields.map((f) => f.trim()).filter(Boolean))].slice(0, 64);
  const use = names.length > 0 ? names : [...CONTACT_FIELDS];
  return normalizeRecipientTable({
    fields: use,
    records: [Object.fromEntries(use.map((field) => [field, '']))],
  });
}

export interface AddressListResult {
  table: RecipientTable;
  /** Named refusals; empty when the operation applied. */
  issues: string[];
}

const result = (table: RecipientTable, issues: string[] = []): AddressListResult => ({
  table: normalizeRecipientTable(table),
  issues,
});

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

export function renameAddressField(
  table: RecipientTable,
  field: string,
  next: string,
): AddressListResult {
  const name = next.trim();
  if (!table.fields.includes(field)) return result(table, [`unknown-field:${field}`]);
  if (!name) return result(table, ['empty-field-name']);
  if (name !== field && table.fields.some((f) => f.toLowerCase() === name.toLowerCase()))
    return result(table, [`duplicate-field:${name}`]);
  return result({
    fields: table.fields.map((f) => (f === field ? name : f)),
    records: table.records.map((record) =>
      Object.fromEntries(
        Object.entries(record).map(([key, value]) => [key === field ? name : key, value]),
      ),
    ),
    included: table.included,
  });
}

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

export function removeAddressRecord(table: RecipientTable, index: number): AddressListResult {
  if (index < 0 || index >= table.records.length) return result(table, [`unknown-record:${index}`]);
  return result({
    fields: table.fields,
    records: table.records.filter((_, i) => i !== index),
    included: table.included.filter((_, i) => i !== index),
  });
}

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

/** Find recipient: folded substring search across every field. */
export function findRecipient(table: RecipientTable, query: string): number[] {
  const needle = query.trim().toLowerCase();
  if (!needle) return table.records.map((_, i) => i);
  return table.records
    .map((record, i) => ({ record, i }))
    .filter(({ record }) =>
      table.fields.some((field) => (record[field] ?? '').toLowerCase().includes(needle)),
    )
    .map(({ i }) => i);
}
