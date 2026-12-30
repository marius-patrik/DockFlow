import type { RecipientTable } from './mailings';
import { normalizeRecipientTable } from './normalize-recipient-table';

/** Parse CSV/TSV/semicolon text with quoted cells; first row is fields. */
export function parseRecipientText(text: string): RecipientTable {
  const sample = text.slice(0, 4096);
  const delimiter = ['\t', ';', ','].sort(
    (a, b) => sample.split(b).length - sample.split(a).length,
  )[0] as string;
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i] as string;
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (ch === '"') quoted = false;
      else cell += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === delimiter) {
      row.push(cell.trim());
      cell = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') i++;
      row.push(cell.trim());
      cell = '';
      if (row.some(Boolean)) rows.push(row);
      row = [];
    } else cell += ch;
  }
  row.push(cell.trim());
  if (row.some(Boolean)) rows.push(row);
  const fields = (rows[0] ?? []).map((f, i) => f || `Field${i + 1}`);
  const records = rows
    .slice(1)
    .map((cells) => Object.fromEntries(fields.map((field, i) => [field, cells[i] ?? ''])));
  return normalizeRecipientTable({ fields, records });
}
