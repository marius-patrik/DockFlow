import { parseOtpInput } from '../keychain-otp';
import type { LoginPayload } from '../keychain-types';
import { buildImportedItem } from './build-imported-item';
import { CSV_COLUMNS } from './csv-columns';
import type { ImportedItem } from './imported-item';
import { parseCsv } from './parse-csv';

/** Parse a generic login CSV (Bitwarden / Chrome / 1Password headers). */
export function parseCsvImport(text: string): ImportedItem[] {
  const rows = parseCsv(text);
  if (rows.length < 2) throw new Error('CSV needs a header row and at least one item');
  const headers = (rows[0] ?? []).map((header) => header.trim().toLowerCase());
  const column = (key: string): number =>
    headers.findIndex((header) => (CSV_COLUMNS[key] ?? []).includes(header));
  const index = Object.fromEntries(Object.keys(CSV_COLUMNS).map((key) => [key, column(key)]));
  if ((index.title ?? -1) < 0 && (index.username ?? -1) < 0) {
    throw new Error('CSV headers not recognised (expected name/username/password/url…)');
  }
  const cell = (row: string[], key: string): string => {
    const columnIndex = index[key] ?? -1;
    return columnIndex >= 0 ? (row[columnIndex] ?? '').trim() : '';
  };
  return rows.slice(1).map((row) => {
    const title = cell(row, 'title');
    const url = cell(row, 'url');
    return buildImportedItem({
      type: 'login',
      title: title || url,
      username: cell(row, 'username'),
      urls: url ? [url] : [],
      folder: cell(row, 'folder'),
      favourite: /^(1|true|yes)$/i.test(cell(row, 'favourite')),
      payload: {
        password: cell(row, 'password'),
        notes: cell(row, 'notes'),
        totp: cell(row, 'totp') ? parseOtpInput(cell(row, 'totp'), title) : null,
      } satisfies LoginPayload,
    });
  });
}
