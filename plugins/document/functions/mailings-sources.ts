/**
 * Document §8 Mailings existing-list source conversion.
 * Pure and junk-tolerant: turns an already-decoded existing list —
 * an Excel workbook grid, an Access table/query, a server data
 * source payload, or Outlook/Graph contacts — into a
 * RecipientTable. Binary .xlsx/.accdb decoding itself stays a named
 * server-conversion route (`mailings-recipients.ts` classifies it);
 * this engine is what the decoded payload converts through, so the
 * sheet/table choice, header handling, typed-cell coercion and
 * named refusals are one tested contract instead of per-dialog
 * guesswork. Nothing is silently dropped: blank rows, duplicate
 * headers, error/formula cells, dropped binary columns and caps
 * all surface in `issues`.
 */
import { omitUndefined } from '@dockflow/lib/omit-undefined';
import { normalizeRecipientTable, parseRecipientText, type RecipientTable } from './mailings';
import {
  classifyExistingList,
  contactsToRecipientTable,
  type ExistingListFormat,
  type MergeContact,
} from './mailings-recipients';

export interface SourceConversion {
  /** Null only on a named refusal (see issues). */
  table: RecipientTable | null;
  format: ExistingListFormat;
  /** Selected sheet/table/query name, when the source has named parts. */
  sourceName: string | null;
  issues: string[];
}

const MAX_FIELDS = 64;
const MAX_RECORDS = 5000;
const MAX_CELL = 2000;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value) && !(value instanceof Date);

const dedupe = (issues: string[]): string[] => [...new Set(issues)];

function formatNumber(value: number): string {
  if (!Number.isFinite(value)) return '';
  if (Number.isInteger(value)) return String(value);
  if (Math.abs(value) >= 1e15 || Math.abs(value) < 1e-6) return String(value);
  return String(Number(value.toFixed(10)));
}

function formatDateText(text: string): string {
  const trimmed = text.trim();
  const parsed = new Date(trimmed);
  if (Number.isNaN(parsed.getTime())) return trimmed;
  const iso = parsed.toISOString();
  return iso.slice(11, 16) === '00:00'
    ? iso.slice(0, 10)
    : `${iso.slice(0, 10)} ${iso.slice(11, 16)}`;
}

/** Excel serial day (1900 system, incl. the fictitious 1900-02-29). */
function excelSerialToText(serial: number): string {
  if (!Number.isFinite(serial) || serial < 0) return '';
  const base = Date.UTC(1899, 11, 30) + (serial < 60 ? 86_400_000 : 0);
  const ms = base + Math.round(serial * 86_400_000);
  const iso = new Date(ms).toISOString();
  return iso.slice(11, 16) === '00:00'
    ? iso.slice(0, 10)
    : `${iso.slice(0, 10)} ${iso.slice(11, 16)}`;
}

/**
 * One decoded cell to merge text. Typed cells from spreadsheet /
 * database decoders arrive as small objects: `{ formula, result }`,
 * `{ error }`, `{ date }`, `{ serial, isDate }`, `{ text }`
 * (hyperlink display text) or `{ value }`.
 */
export function coerceSourceCell(value: unknown, issues: string[] = []): string {
  if (value === null || value === undefined) return '';
  if (typeof value === 'string')
    return value
      .replace(/^\uFEFF/, '')
      .trim()
      .slice(0, MAX_CELL);
  if (typeof value === 'number') return formatNumber(value);
  if (typeof value === 'boolean') return value ? 'Yes' : 'No';
  if (value instanceof Date)
    return Number.isNaN(value.getTime()) ? '' : formatDateText(value.toISOString());
  if (Array.isArray(value))
    return value
      .map((item) => coerceSourceCell(item, issues))
      .filter(Boolean)
      .join('; ')
      .slice(0, MAX_CELL);
  if (isRecord(value)) return coerceTypedCell(value, issues);
  return String(value).slice(0, MAX_CELL);
}

function coerceTypedCell(value: Record<string, unknown>, issues: string[]): string {
  if (typeof value.error === 'string' && value.error) {
    issues.push(`cell-error:${value.error}`);
    return '';
  }
  if ('formula' in value) {
    if (!('result' in value) || value.result === undefined) {
      issues.push('formula-without-result');
      return '';
    }
    return coerceSourceCell(value.result, issues);
  }
  if (typeof value.serial === 'number' && (value.isDate === true || value.dateFormat))
    return excelSerialToText(value.serial);
  if (typeof value.date === 'string' || typeof value.date === 'number')
    return typeof value.date === 'number'
      ? excelSerialToText(value.date)
      : formatDateText(value.date);
  if (typeof value.text === 'string') return coerceSourceCell(value.text, issues);
  if ('value' in value) return coerceSourceCell(value.value, issues);
  return JSON.stringify(value).slice(0, MAX_CELL);
}

/** Header names: blanks become FieldN, duplicates get a (n) suffix. */
function headerFields(raw: string[], issues: string[]): string[] {
  const seen = new Map<string, number>();
  return raw.slice(0, MAX_FIELDS).map((name, i) => {
    const base = name.trim() || `Field${i + 1}`;
    const key = base.toLowerCase();
    const count = (seen.get(key) ?? 0) + 1;
    seen.set(key, count);
    if (count === 1) return base;
    issues.push(`duplicate-header:${base}`);
    return `${base} (${count})`;
  });
}

function tableFromRows(fields: string[], rows: string[][], issues: string[]): RecipientTable {
  let blank = 0;
  const records: Record<string, string>[] = [];
  for (const row of rows) {
    if (row.every((cell) => cell === '')) {
      blank++;
      continue;
    }
    if (records.length >= MAX_RECORDS) {
      issues.push('records-truncated');
      break;
    }
    records.push(Object.fromEntries(fields.map((field, i) => [field, row[i] ?? ''])));
  }
  if (blank > 0) issues.push(`blank-rows-skipped:${blank}`);
  if (records.length === 0) issues.push('no-records');
  return normalizeRecipientTable({ fields, records });
}

/**
 * A decoded sheet/table grid (array of row arrays). The first
 * non-blank row is the header row unless `headerRow: false`, in
 * which case fields are Field1…FieldN and every row is data.
 */
export function recipientTableFromGrid(
  grid: unknown,
  options: {
    headerRow?: boolean | undefined;
    format?: ExistingListFormat | undefined;
    sourceName?: string | undefined;
  } = {},
): SourceConversion {
  const format = options.format ?? 'excel';
  const sourceName = options.sourceName ?? null;
  const issues: string[] = [];
  const rows = (Array.isArray(grid) ? grid : []).filter(Array.isArray) as unknown[][];
  const width = Math.max(0, ...rows.map((row) => row.length));
  if (rows.length === 0 || width === 0)
    return { table: null, format, sourceName, issues: ['empty-source'] };
  if (width > MAX_FIELDS) issues.push('columns-truncated');
  const text = rows.map((row) =>
    Array.from({ length: Math.min(width, MAX_FIELDS) }, (_, i) => coerceSourceCell(row[i], issues)),
  );
  const firstData = text.findIndex((row) => row.some(Boolean));
  if (firstData === -1) return { table: null, format, sourceName, issues: ['empty-source'] };
  if (options.headerRow === false) {
    const fields = headerFields(
      Array.from({ length: Math.min(width, MAX_FIELDS) }, (_, i) => `Field${i + 1}`),
      issues,
    );
    return {
      table: tableFromRows(fields, text.slice(firstData), issues),
      format,
      sourceName,
      issues: dedupe(issues),
    };
  }
  const fields = headerFields(text[firstData] as string[], issues);
  return {
    table: tableFromRows(fields, text.slice(firstData + 1), issues),
    format,
    sourceName,
    issues: dedupe(issues),
  };
}

interface NamedPart {
  name: string;
  rows: unknown;
  hidden: boolean;
  columns?: unknown;
}

function partFromEntry(entry: unknown): NamedPart | null {
  if (!isRecord(entry) || typeof entry.name !== 'string' || !entry.name) return null;
  return {
    name: entry.name,
    rows: entry.rows ?? entry.data ?? entry.records,
    hidden: entry.hidden === true || entry.state === 'hidden' || entry.visible === false,
    columns: entry.columns,
  };
}

function namedParts(payload: unknown, keys: string[]): NamedPart[] {
  if (!isRecord(payload)) return [];
  const parts: NamedPart[] = [];
  for (const key of keys) {
    const value = payload[key];
    if (Array.isArray(value)) {
      for (const entry of value) {
        const part = partFromEntry(entry);
        if (part) parts.push(part);
      }
    } else if (isRecord(value)) {
      // SheetJS-style { sheets: { Sheet1: rows } }.
      for (const [name, rows] of Object.entries(value))
        parts.push({ name, rows: isRecord(rows) ? (rows.rows ?? rows.data) : rows, hidden: false });
    }
  }
  return parts;
}

function selectPart(
  parts: NamedPart[],
  wanted: string | number | undefined,
  kind: 'sheet' | 'table',
): { part: NamedPart | null; issues: string[] } {
  const visible = parts.filter((part) => !part.hidden);
  if (wanted === undefined) {
    const part = visible[0] ?? null;
    return part
      ? { part, issues: parts.length > 1 ? [`${kind}-selected:${part.name}`] : [] }
      : { part: null, issues: [`no-${kind}s`] };
  }
  const part =
    typeof wanted === 'number'
      ? (parts[wanted] ?? null)
      : (parts.find((p) => p.name.toLowerCase() === wanted.trim().toLowerCase()) ?? null);
  if (!part)
    return {
      part: null,
      issues: [
        `unknown-${kind}:${wanted}`,
        `available-${kind}s:${parts.map((p) => p.name).join(',')}`,
      ],
    };
  return { part, issues: part.hidden ? [`hidden-${kind}:${part.name}`] : [] };
}

/**
 * Decoded Excel workbook: `{ sheets: [{ name, rows }] }` or the
 * SheetJS `{ sheets: { name: rows } }` map. Selects a sheet by
 * name/index, defaulting to the first visible sheet.
 */
export function recipientTableFromWorkbook(
  workbook: unknown,
  options: { sheet?: string | number | undefined; headerRow?: boolean | undefined } = {},
): SourceConversion {
  const parts = namedParts(workbook, ['sheets', 'worksheets']);
  if (parts.length === 0 && Array.isArray(workbook))
    return recipientTableFromGrid(workbook, omitUndefined({ headerRow: options.headerRow }));
  const { part, issues } = selectPart(parts, options.sheet, 'sheet');
  if (!part) return { table: null, format: 'excel', sourceName: null, issues };
  const converted = recipientTableFromGrid(
    part.rows,
    omitUndefined({ headerRow: options.headerRow, sourceName: part.name }),
  );
  return { ...converted, issues: dedupe([...issues, ...converted.issues]) };
}

const DROPPED_ACCESS_TYPES = new Set(['attachment', 'ole', 'binary', 'image']);

/**
 * Decoded Access database: `{ tables: [{ name, columns:
 * [{ name, type }], rows }], queries: [...] }` (rows as arrays or
 * column-keyed objects), or one bare table object. Attachment/OLE
 * columns drop by name; MSys* system tables refuse.
 */
export function recipientTableFromAccess(
  database: unknown,
  options: { table?: string | number | undefined } = {},
): SourceConversion {
  let parts = namedParts(database, ['tables', 'queries', 'views']);
  if (parts.length === 0 && isRecord(database) && Array.isArray(database.rows))
    parts = [
      {
        name: typeof database.name === 'string' ? database.name : 'Table',
        rows: database.rows,
        hidden: false,
        columns: database.columns,
      },
    ];
  const userParts = parts.filter((part) => !/^msys/i.test(part.name));
  const { part, issues } = selectPart(userParts, options.table, 'table');
  if (!part) {
    const system =
      typeof options.table === 'string' && /^msys/i.test(options.table)
        ? [`system-table:${options.table}`]
        : issues;
    return { table: null, format: 'access', sourceName: null, issues: system };
  }
  const allIssues = [...issues];
  const rawColumns = Array.isArray(part.columns) ? part.columns : [];
  const columns = rawColumns
    .map((column) =>
      isRecord(column)
        ? {
            name: typeof column.name === 'string' ? column.name : '',
            type: typeof column.type === 'string' ? column.type.toLowerCase() : '',
          }
        : { name: String(column ?? ''), type: '' },
    )
    .filter((column) => column.name);
  const kept = columns.filter((column) => {
    if (!DROPPED_ACCESS_TYPES.has(column.type)) return true;
    allIssues.push(`dropped-column:${column.name}:${column.type}`);
    return false;
  });
  const rows = Array.isArray(part.rows) ? part.rows : [];
  if (kept.length === 0) {
    // No column metadata: fall back to grid/header handling.
    const converted = recipientTableFromGrid(rows, { format: 'access', sourceName: part.name });
    return { ...converted, issues: dedupe([...allIssues, ...converted.issues]) };
  }
  if (kept.length > MAX_FIELDS) allIssues.push('columns-truncated');
  const fields = headerFields(
    kept.slice(0, MAX_FIELDS).map((column) => column.name),
    allIssues,
  );
  const textRows = rows.map((row) =>
    kept.slice(0, MAX_FIELDS).map((column) => {
      const cell = Array.isArray(row)
        ? row[columns.indexOf(column)]
        : isRecord(row)
          ? (row[column.name] ??
            row[Object.keys(row).find((k) => k.toLowerCase() === column.name.toLowerCase()) ?? ''])
          : undefined;
      if ((column.type === 'date' || column.type === 'datetime') && typeof cell === 'string')
        return formatDateText(cell);
      return coerceSourceCell(cell, allIssues);
    }),
  );
  return {
    table: tableFromRows(fields, textRows, allIssues),
    format: 'access',
    sourceName: part.name,
    issues: dedupe(allIssues),
  };
}

/**
 * Server data source payload: an array of row objects,
 * `{ value | records | rows | data: [...] }` (OData/Graph style,
 * `@odata.*` keys stripped), `{ columns, rows: [[...]] }`, or an
 * already-shaped `{ fields, records }` table. Nested objects
 * flatten one level as `parent.child` fields.
 */
function flattenServerRow(
  entry: Record<string, unknown>,
  fields: string[],
  issues: string[],
): Record<string, string> {
  const flat: Record<string, string> = {};
  const put = (name: string, value: unknown) => {
    if (!fields.includes(name) && fields.length < MAX_FIELDS) fields.push(name);
    if (fields.includes(name)) flat[name] = coerceSourceCell(value, issues);
  };
  for (const [key, value] of Object.entries(entry)) {
    if (key.startsWith('@odata.') || key.startsWith('$')) continue;
    if (isRecord(value))
      for (const [child, childValue] of Object.entries(value)) put(`${key}.${child}`, childValue);
    else put(key, value);
  }
  return flat;
}

export function recipientTableFromServerSource(payload: unknown): SourceConversion {
  const issues: string[] = [];
  const fail = (issue: string): SourceConversion => ({
    table: null,
    format: 'server',
    sourceName: null,
    issues: [issue],
  });
  if (isRecord(payload) && Array.isArray(payload.fields) && Array.isArray(payload.records))
    return {
      table: normalizeRecipientTable(payload),
      format: 'server',
      sourceName: null,
      issues,
    };
  if (isRecord(payload) && Array.isArray(payload.columns) && Array.isArray(payload.rows)) {
    const names = payload.columns.map((column) =>
      isRecord(column) ? String(column.name ?? '') : String(column ?? ''),
    );
    const grid = [names, ...(payload.rows as unknown[])];
    const converted = recipientTableFromGrid(grid, { format: 'server' });
    return converted;
  }
  const list = Array.isArray(payload)
    ? payload
    : isRecord(payload)
      ? [payload.value, payload.records, payload.rows, payload.data].find(Array.isArray)
      : undefined;
  if (!list) return fail('empty-source');
  const fields: string[] = [];
  const flatRows: Record<string, string>[] = [];
  let skipped = 0;
  for (const entry of list) {
    if (!isRecord(entry)) {
      skipped++;
      continue;
    }
    flatRows.push(flattenServerRow(entry, fields, issues));
  }
  if (fields.length === 0) return fail('empty-source');
  if (skipped > 0) issues.push(`rows-skipped:${skipped}`);
  const textRows = flatRows.map((row) => fields.map((field) => row[field] ?? ''));
  return {
    table: tableFromRows(fields, textRows, issues),
    format: 'server',
    sourceName: null,
    issues: dedupe(issues),
  };
}

const pick = (record: Record<string, unknown>, keys: string[]): string => {
  for (const key of keys) {
    const value = record[key];
    if (typeof value === 'string' && value.trim()) return value.trim();
  }
  return '';
};

/**
 * Outlook / Microsoft Graph contacts: `companyName`,
 * `email1Address` or `emailAddresses: [{ address }]`,
 * `businessAddress: { street, city, state, postalCode, country }`
 * (home address as fallback), plain array or `{ value: [...] }`.
 */
export function outlookContactsToRecipientTable(contacts: unknown): SourceConversion {
  const list = Array.isArray(contacts)
    ? contacts
    : isRecord(contacts) && Array.isArray(contacts.value)
      ? contacts.value
      : [];
  const mapped: MergeContact[] = list.filter(isRecord).map((contact) => {
    const address = isRecord(contact.businessAddress)
      ? contact.businessAddress
      : isRecord(contact.homeAddress)
        ? contact.homeAddress
        : {};
    const emails = Array.isArray(contact.emailAddresses) ? contact.emailAddresses : [];
    const firstEmail = emails.find(isRecord);
    return {
      displayName: pick(contact, ['displayName', 'fullName', 'fileAs']),
      givenName: pick(contact, ['givenName', 'firstName']),
      surname: pick(contact, ['surname', 'lastName']),
      company: pick(contact, ['companyName', 'company']),
      email:
        pick(contact, ['email1Address', 'emailAddress', 'email']) ||
        (firstEmail ? pick(firstEmail, ['address', 'email']) : ''),
      street:
        pick(contact, ['businessAddressStreet', 'homeAddressStreet', 'street']) ||
        pick(address, ['street']),
      city:
        pick(contact, ['businessAddressCity', 'homeAddressCity', 'city']) ||
        pick(address, ['city']),
      state:
        pick(contact, ['businessAddressState', 'homeAddressState', 'state']) ||
        pick(address, ['state']),
      postalCode:
        pick(contact, ['businessAddressPostalCode', 'homeAddressPostalCode', 'postalCode']) ||
        pick(address, ['postalCode']),
      country:
        pick(contact, ['businessAddressCountry', 'homeAddressCountry', 'country']) ||
        pick(address, ['countryOrRegion', 'country']),
    };
  });
  if (mapped.length === 0)
    return { table: null, format: 'outlook-contacts', sourceName: null, issues: ['empty-source'] };
  return {
    table: contactsToRecipientTable(mapped),
    format: 'outlook-contacts',
    sourceName: null,
    issues: [],
  };
}

export interface ExistingListSourceInput {
  fileName?: string | undefined;
  format?: ExistingListFormat | undefined;
  /** CSV/TSV text. */
  text?: string | undefined;
  /** Decoded Excel workbook payload. */
  workbook?: unknown;
  /** Decoded Access database payload. */
  database?: unknown;
  /** Server data source payload. */
  payload?: unknown;
  /** Outlook/Graph contacts. */
  contacts?: unknown;
  sheet?: string | number | undefined;
  table?: string | number | undefined;
  headerRow?: boolean | undefined;
}

/**
 * One entry point for Select Recipients → Use an existing list.
 * Excel/Access without a decoded payload refuse by name as
 * `binary-not-decoded:<format>` — the binary decode is the server
 * conversion step, never a silent client parse.
 */
export function convertExistingListSource(input: ExistingListSourceInput): SourceConversion {
  const format =
    input.format ??
    (input.fileName
      ? classifyExistingList(input.fileName).format
      : input.workbook !== undefined
        ? 'excel'
        : input.database !== undefined
          ? 'access'
          : input.contacts !== undefined
            ? 'outlook-contacts'
            : input.payload !== undefined
              ? 'server'
              : 'unknown');
  switch (format) {
    case 'csv':
    case 'tsv':
      return typeof input.text === 'string'
        ? { table: parseRecipientText(input.text), format, sourceName: null, issues: [] }
        : { table: null, format, sourceName: null, issues: ['missing-text'] };
    case 'excel':
      return input.workbook === undefined
        ? { table: null, format, sourceName: null, issues: ['binary-not-decoded:excel'] }
        : recipientTableFromWorkbook(
            input.workbook,
            omitUndefined({ sheet: input.sheet, headerRow: input.headerRow }),
          );
    case 'access':
      return input.database === undefined
        ? { table: null, format, sourceName: null, issues: ['binary-not-decoded:access'] }
        : recipientTableFromAccess(input.database, omitUndefined({ table: input.table }));
    case 'outlook-contacts':
      return outlookContactsToRecipientTable(input.contacts ?? input.payload);
    case 'server':
      return recipientTableFromServerSource(input.payload);
    default:
      return {
        table: null,
        format: 'unknown',
        sourceName: null,
        issues: [`unsupported-source:${input.fileName ?? 'unknown'}`],
      };
  }
}

export function existingListSourceCatalogue() {
  return {
    formats: [
      { format: 'csv', route: 'parse-text' },
      { format: 'tsv', route: 'parse-text' },
      { format: 'excel', route: 'server-convert', payload: 'decoded workbook sheets/rows' },
      { format: 'access', route: 'server-convert', payload: 'decoded tables/queries/columns/rows' },
      { format: 'outlook-contacts', route: 'contacts', payload: 'Outlook/Graph contact records' },
      {
        format: 'server',
        route: 'payload',
        payload: 'row objects, columns+rows, or fields+records',
      },
    ],
    caps: { fields: MAX_FIELDS, records: MAX_RECORDS, cellChars: MAX_CELL },
  };
}
