/**
 * Document §8 Mailings engine (.agents/notes/requirements/document-mailings.md).
 * Pure and junk-tolerant: recipient tables, CSV/TSV parsing,
 * sort/filter/dedupe/validation, match fields, address block and
 * greeting line, merge rendering with rules, envelopes and labels.
 */

export type MergeKind = 'letters' | 'email' | 'envelopes' | 'labels' | 'directory' | 'normal';
export const MERGE_KINDS: MergeKind[] = [
  'letters',
  'email',
  'envelopes',
  'labels',
  'directory',
  'normal',
];
export const WIZARD_STEPS = [
  'document-type',
  'starting-document',
  'recipients',
  'write-letter',
  'preview',
  'finish',
] as const;

export interface RecipientTable {
  fields: string[];
  records: Record<string, string>[];
  included: boolean[];
}

export const CANONICAL_FIELDS = [
  'Title',
  'FirstName',
  'LastName',
  'Company',
  'Address1',
  'Address2',
  'City',
  'State',
  'PostalCode',
  'Country',
  'Email',
] as const;

const fold = (value: string) =>
  value
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');

export function normalizeRecipientTable(value: unknown): RecipientTable {
  const raw = (value ?? {}) as Partial<RecipientTable>;
  const fields = Array.isArray(raw.fields)
    ? [
        ...new Set(raw.fields.filter((f): f is string => typeof f === 'string' && !!f.trim())),
      ].slice(0, 64)
    : [];
  const records = Array.isArray(raw.records)
    ? raw.records.slice(0, 5000).map((record) => {
        const out: Record<string, string> = {};
        for (const field of fields) {
          const cell = (record as Record<string, unknown>)?.[field];
          out[field] = typeof cell === 'string' ? cell : cell == null ? '' : String(cell);
        }
        return out;
      })
    : [];
  const included = records.map((_, i) => raw.included?.[i] !== false);
  return { fields, records, included };
}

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

export type FilterOperator = 'equals' | 'not-equals' | 'contains' | 'blank' | 'not-blank';
export interface RecipientFilter {
  field: string;
  operator: FilterOperator;
  value: string;
}

function matches(record: Record<string, string>, filter: RecipientFilter): boolean {
  const cell = fold(record[filter.field] ?? '');
  const value = fold(filter.value);
  switch (filter.operator) {
    case 'equals':
      return cell === value;
    case 'not-equals':
      return cell !== value;
    case 'contains':
      return cell.includes(value);
    case 'blank':
      return cell === '';
    case 'not-blank':
      return cell !== '';
  }
}

export function filterRecipients(
  table: RecipientTable,
  filters: RecipientFilter[],
  join: 'and' | 'or' = 'and',
): number[] {
  return table.records
    .map((record, i) => ({ record, i }))
    .filter(({ record }) =>
      filters.length === 0
        ? true
        : join === 'and'
          ? filters.every((f) => matches(record, f))
          : filters.some((f) => matches(record, f)),
    )
    .map(({ i }) => i);
}

export function sortRecipients(table: RecipientTable, field: string, descending = false): number[] {
  const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' });
  return table.records
    .map((_, i) => i)
    .sort(
      (a, b) =>
        collator.compare(table.records[a]?.[field] ?? '', table.records[b]?.[field] ?? '') *
        (descending ? -1 : 1),
    );
}

export function findDuplicates(table: RecipientTable): number[][] {
  const seen = new Map<string, number[]>();
  table.records.forEach((record, i) => {
    const key = table.fields.map((f) => fold(record[f] ?? '')).join('|');
    seen.set(key, [...(seen.get(key) ?? []), i]);
  });
  return [...seen.values()].filter((group) => group.length > 1);
}

/** Map canonical address fields onto source fields by folded name/aliases. */
export function matchFields(fields: string[]): Record<string, string | null> {
  const aliases: Record<string, string[]> = {
    FirstName: ['firstname', 'givenname', 'meno', 'jmeno'],
    LastName: ['lastname', 'surname', 'familyname', 'priezvisko', 'prijmeni'],
    Address1: ['address1', 'address', 'street', 'ulica', 'ulice'],
    PostalCode: ['postalcode', 'zip', 'zipcode', 'psc'],
    City: ['city', 'town', 'mesto'],
    Country: ['country', 'krajina', 'zeme'],
    Email: ['email', 'mail', 'emailaddress'],
    Company: ['company', 'organisation', 'organization', 'firma'],
  };
  const out: Record<string, string | null> = {};
  for (const canonical of CANONICAL_FIELDS) {
    const names = [fold(canonical), ...(aliases[canonical] ?? [])];
    out[canonical] = fields.find((f) => names.includes(fold(f))) ?? null;
  }
  return out;
}

const get = (record: Record<string, string>, mapping: Record<string, string | null>, key: string) =>
  (mapping[key] ? record[mapping[key] as string] : '')?.trim() ?? '';

export function addressBlock(
  record: Record<string, string>,
  mapping: Record<string, string | null>,
  options: { company?: boolean; country?: boolean } = {},
): string {
  const name = [
    get(record, mapping, 'Title'),
    get(record, mapping, 'FirstName'),
    get(record, mapping, 'LastName'),
  ]
    .filter(Boolean)
    .join(' ');
  const cityLine = [
    get(record, mapping, 'PostalCode'),
    get(record, mapping, 'City'),
    get(record, mapping, 'State'),
  ]
    .filter(Boolean)
    .join(' ');
  return [
    name,
    options.company === false ? '' : get(record, mapping, 'Company'),
    get(record, mapping, 'Address1'),
    get(record, mapping, 'Address2'),
    cityLine,
    options.country ? get(record, mapping, 'Country') : '',
  ]
    .filter(Boolean)
    .join('\n');
}

export function greetingLine(
  record: Record<string, string>,
  mapping: Record<string, string | null>,
  options: { style?: 'dear' | 'hello' | 'none'; fallback?: string } = {},
): string {
  const name =
    [get(record, mapping, 'Title'), get(record, mapping, 'LastName')].filter(Boolean).join(' ') ||
    get(record, mapping, 'FirstName');
  if (!name) return options.fallback ?? 'Dear Sir or Madam,';
  if (options.style === 'hello') return `Hello ${name},`;
  if (options.style === 'none') return `${name},`;
  return `Dear ${name},`;
}

export interface RecipientIssue {
  index: number;
  problems: string[];
}

export function validateRecipients(table: RecipientTable): RecipientIssue[] {
  const mapping = matchFields(table.fields);
  const issues: RecipientIssue[] = [];
  table.records.forEach((record, index) => {
    if (!table.included[index]) return;
    const problems: string[] = [];
    if (
      !get(record, mapping, 'FirstName') &&
      !get(record, mapping, 'LastName') &&
      !get(record, mapping, 'Company')
    )
      problems.push('missing-name');
    if (mapping.Address1 && !get(record, mapping, 'Address1')) problems.push('missing-address');
    const email = get(record, mapping, 'Email');
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) problems.push('invalid-email');
    if (problems.length) issues.push({ index, problems });
  });
  return issues;
}

/**
 * Render one merged document. Supports «Field» / {{Field}},
 * «AddressBlock», «GreetingLine», {{#if Field=value}}…{{else}}…{{/if}},
 * {{MergeRecord}} and {{SkipIf Field=value}} (returns null).
 */
export function renderMerge(
  template: string,
  record: Record<string, string>,
  options: { mapping?: Record<string, string | null>; recordNumber?: number } = {},
): string | null {
  const mapping = options.mapping ?? matchFields(Object.keys(record));
  const skip = template.match(/\{\{SkipIf\s+([^}=]+)=([^}]*)\}\}/);
  if (skip && fold(record[(skip[1] as string).trim()] ?? '') === fold((skip[2] as string).trim()))
    return null;
  let out = template.replace(/\{\{SkipIf[^}]*\}\}/g, '');
  out = out.replace(
    /\{\{#if\s+([^}=]+)=([^}]*)\}\}([\s\S]*?)(?:\{\{else\}\}([\s\S]*?))?\{\{\/if\}\}/g,
    (_m, field: string, value: string, yes: string, no = '') =>
      fold(record[field.trim()] ?? '') === fold(value.trim()) ? yes : no,
  );
  out = out
    .replace(/«AddressBlock»|\{\{AddressBlock\}\}/g, addressBlock(record, mapping))
    .replace(/«GreetingLine»|\{\{GreetingLine\}\}/g, greetingLine(record, mapping))
    .replace(/\{\{MergeRecord\}\}/g, String(options.recordNumber ?? 1));
  out = out.replace(/«([^»]+)»|\{\{([^}]+)\}\}/g, (_m, a?: string, b?: string) => {
    const field = (a ?? b ?? '').trim();
    const exact = record[field];
    if (exact !== undefined) return exact;
    const found = Object.keys(record).find((key) => fold(key) === fold(field));
    return found ? (record[found] as string) : '';
  });
  return out;
}

export interface MergeResult {
  documents: { index: number; text: string }[];
  skipped: number[];
  issues: RecipientIssue[];
}

interface MergeSegment {
  text: string;
  /** Advance to the next included record before this segment; a field
   * condition (NextRecordIf) is tested against the current record. */
  advance: { field: string; value: string } | 'always' | null;
}

const NEXT_RECORD = /\{\{Next\s?Record(?:If\s+([^}=]+)=([^}]*))?\}\}|«Next\s?Record»/g;

/** Split a template on {{NextRecord}} / {{NextRecordIf Field=value}} /
 * «Next Record» rule tokens, keeping each advance condition. */
function mergeSegments(template: string): MergeSegment[] {
  const segments: MergeSegment[] = [];
  let advance: MergeSegment['advance'] = null;
  let last = 0;
  for (const match of template.matchAll(NEXT_RECORD)) {
    segments.push({ text: template.slice(last, match.index), advance });
    advance =
      match[1] === undefined
        ? 'always'
        : { field: match[1].trim(), value: (match[2] ?? '').trim() };
    last = match.index + match[0].length;
  }
  segments.push({ text: template.slice(last), advance });
  return segments;
}

/**
 * Merge the template over every included record. A NextRecord rule
 * advances to the next included record mid-document, so the fields
 * after it read that record and the outer pass continues after the
 * last consumed record (directory/label style, no repeats). Advancing
 * past the final record renders the remaining fields blank. A SkipIf
 * matching the document's first record skips that record without
 * consuming the records a later segment would have read.
 */
export function runMerge(template: string, table: RecipientTable): MergeResult {
  const mapping = matchFields(table.fields);
  const segments = mergeSegments(template);
  const included = table.records.flatMap((_, index) => (table.included[index] ? [index] : []));
  const documents: MergeResult['documents'] = [];
  const skipped: number[] = [];
  let cursor = 0;
  while (cursor < included.length) {
    const index = included[cursor] as number;
    cursor++;
    let record: Record<string, string> = table.records[index] as Record<string, string>;
    let recordNumber = cursor;
    const parts: string[] = [];
    let skipDocument = false;
    for (const [position, segment] of segments.entries()) {
      if (
        segment.advance === 'always' ||
        (segment.advance !== null &&
          fold(record[segment.advance.field] ?? '') === fold(segment.advance.value))
      ) {
        recordNumber++;
        const next = included[cursor];
        if (next === undefined) record = {};
        else {
          cursor++;
          record = table.records[next] as Record<string, string>;
        }
      }
      const text = renderMerge(segment.text, record, { mapping, recordNumber });
      if (text === null && position === 0) {
        skipDocument = true;
        break;
      }
      parts.push(text ?? '');
    }
    if (skipDocument) skipped.push(index);
    else documents.push({ index, text: parts.join('') });
  }
  return { documents, skipped, issues: validateRecipients(table) };
}

export interface EnvelopeSize {
  id: string;
  label: string;
  widthMm: number;
  heightMm: number;
}
export const ENVELOPES: EnvelopeSize[] = [
  { id: 'dl', label: 'DL', widthMm: 220, heightMm: 110 },
  { id: 'c6', label: 'C6', widthMm: 162, heightMm: 114 },
  { id: 'c5', label: 'C5', widthMm: 229, heightMm: 162 },
  { id: 'c4', label: 'C4', widthMm: 324, heightMm: 229 },
  { id: '10', label: 'Size 10', widthMm: 241, heightMm: 105 },
  { id: 'monarch', label: 'Monarch', widthMm: 191, heightMm: 98 },
];

export interface LabelSize {
  id: string;
  vendor: string;
  product: string;
  widthMm: number;
  heightMm: number;
  columns: number;
  rows: number;
}
export const LABELS: LabelSize[] = [
  {
    id: 'avery-l7160',
    vendor: 'Avery',
    product: 'L7160',
    widthMm: 63.5,
    heightMm: 38.1,
    columns: 3,
    rows: 7,
  },
  {
    id: 'avery-l7163',
    vendor: 'Avery',
    product: 'L7163',
    widthMm: 99.1,
    heightMm: 38.1,
    columns: 2,
    rows: 7,
  },
  {
    id: 'avery-5160',
    vendor: 'Avery',
    product: '5160',
    widthMm: 66.7,
    heightMm: 25.4,
    columns: 3,
    rows: 10,
  },
  {
    id: 'avery-5163',
    vendor: 'Avery',
    product: '5163',
    widthMm: 101.6,
    heightMm: 50.8,
    columns: 2,
    rows: 5,
  },
];

export function labelSheet(
  label: LabelSize,
  addresses: string[],
  options: { single?: { row: number; column: number } } = {},
): string[][] {
  const grid = Array.from({ length: label.rows }, () => Array<string>(label.columns).fill(''));
  if (options.single) {
    const { row, column } = options.single;
    if (grid[row - 1]) grid[row - 1]![column - 1] = addresses[0] ?? '';
    return grid;
  }
  addresses.slice(0, label.rows * label.columns).forEach((address, i) => {
    const row = Math.floor(i / label.columns);
    if (grid[row]) grid[row][i % label.columns] = address;
  });
  return grid;
}

export function mailingsCatalogue() {
  return {
    kinds: MERGE_KINDS,
    wizardSteps: [...WIZARD_STEPS],
    canonicalFields: [...CANONICAL_FIELDS],
    envelopes: ENVELOPES,
    labels: LABELS,
    rules: [
      'ask',
      'fill-in',
      'if-then-else',
      'merge-record',
      'merge-sequence',
      'next-record',
      'next-record-if',
      'set-bookmark',
      'skip-record-if',
    ],
    statusOnly: ['send-email', 'print', 'docx-mergefield-roundtrip', 'contacts-source'],
  };
}
