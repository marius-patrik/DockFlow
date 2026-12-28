export type FieldCategory =
  | 'date-time'
  | 'document-information'
  | 'document-automation'
  | 'equations'
  | 'index-tables'
  | 'links-references'
  | 'mail-merge'
  | 'numbering'
  | 'user-information';

export type FieldStatus = 'supported' | 'partial' | 'status-only';

export interface FieldCatalogueEntry {
  name: string;
  category: FieldCategory;
  description: string;
  switches: string[];
  status: FieldStatus;
  note?: string;
}

export const FIELD_CATEGORIES: FieldCategory[] = [
  'date-time',
  'document-information',
  'document-automation',
  'equations',
  'index-tables',
  'links-references',
  'mail-merge',
  'numbering',
  'user-information',
];

export interface DocumentField {
  instruction: string;
  result: string;
  locked: boolean;
}

export interface FieldBookmark {
  text: string;
  page?: number;
  paragraphNumber?: string;
}

export interface FieldContext {
  now?: string;
  properties?: Record<string, string | number | undefined>;
  customProperties?: Record<string, string | number | undefined>;
  user?: { name?: string; initials?: string; address?: string };
  counts?: { words?: number; chars?: number; pages?: number; sectionPages?: number };
  page?: number;
  section?: number;
  bookmarks?: Record<string, FieldBookmark>;
  variables?: Record<string, string>;
  mergeRecord?: Record<string, string>;
  mergeRecordNumber?: number;
  mergeSequence?: number;
  answers?: Record<string, string>;
  autoText?: Record<string, string>;
  styleRefs?: Record<string, string>;
  notes?: Record<string, number>;
  generated?: Record<string, string>;
  tableValues?: { above?: number[]; below?: number[]; left?: number[]; right?: number[] };
  /** Mutated during evaluation so SEQ/LISTNUM advance in document order. */
  seqCounters?: Record<string, number>;
}

export function normalizeField(raw: unknown): DocumentField {
  const obj = (raw ?? {}) as Record<string, unknown>;
  return {
    instruction: typeof obj.instruction === 'string' ? obj.instruction.slice(0, 2000) : '',
    result: typeof obj.result === 'string' ? obj.result.slice(0, 100_000) : '',
    locked: obj.locked === true,
  };
}

export interface ParsedField {
  name: string;
  args: string[];
  switches: Record<string, string | true>;
  raw: string;
}

/** Tokenise keeping quoted strings and nested { … } groups whole. */
export function tokenize(text: string): string[] {
  const tokens: string[] = [];
  let i = 0;
  while (i < text.length) {
    while (i < text.length && /\s/.test(text[i] ?? '')) i += 1;
    if (i >= text.length) break;
    const ch = text[i] ?? '';
    if (ch === '"') {
      let j = i + 1;
      let value = '';
      while (j < text.length && text[j] !== '"') {
        value += text[j];
        j += 1;
      }
      tokens.push(value);
      i = j + 1;
    } else if (ch === '{') {
      let depth = 0;
      let j = i;
      while (j < text.length) {
        if (text[j] === '{') depth += 1;
        if (text[j] === '}') depth -= 1;
        j += 1;
        if (depth === 0) break;
      }
      tokens.push(text.slice(i, j));
      i = j;
    } else {
      let j = i;
      while (j < text.length && !/\s/.test(text[j] ?? '')) j += 1;
      tokens.push(text.slice(i, j));
      i = j;
    }
  }
  return tokens;
}

export function parseFieldInstruction(instruction: string): ParsedField {
  const raw = instruction.trim().replace(/^\{+/, '').replace(/\}+$/, '').trim();
  if (raw.startsWith('=')) {
    const tokens = tokenize(raw.slice(1));
    const switches: Record<string, string | true> = {};
    const args: string[] = [];
    for (let i = 0; i < tokens.length; i += 1) {
      const token = tokens[i] ?? '';
      if (token.startsWith('\\')) {
        switches[token.slice(1).toLowerCase()] = tokens[i + 1] ?? true;
        i += 1;
      } else args.push(token);
    }
    return { name: 'FORMULA', args: [args.join(' ')], switches, raw };
  }
  const tokens = tokenize(raw);
  const name = (tokens[0] ?? '').toUpperCase();
  const args: string[] = [];
  const switches: Record<string, string | true> = {};
  for (let i = 1; i < tokens.length; i += 1) {
    const token = tokens[i] ?? '';
    if (token.startsWith('\\') && token.length >= 2 && !/^\\\d/.test(token)) {
      const key = token.slice(1).toLowerCase();
      const next = tokens[i + 1];
      if (next !== undefined && !next.startsWith('\\')) {
        switches[key] = next;
        i += 1;
      } else switches[key] = true;
    } else args.push(token);
  }
  return { name, args, switches, raw };
}

export const MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];
export const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

export function formatDatePicture(date: Date, picture: string): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  const hour24 = date.getUTCHours();
  const hour12 = hour24 % 12 === 0 ? 12 : hour24 % 12;
  const tokens: Array<[string, string]> = [
    ['MMMM', MONTHS[date.getUTCMonth()] ?? ''],
    ['MMM', (MONTHS[date.getUTCMonth()] ?? '').slice(0, 3)],
    ['MM', pad(date.getUTCMonth() + 1)],
    ['M', String(date.getUTCMonth() + 1)],
    ['dddd', DAYS[date.getUTCDay()] ?? ''],
    ['ddd', (DAYS[date.getUTCDay()] ?? '').slice(0, 3)],
    ['dd', pad(date.getUTCDate())],
    ['d', String(date.getUTCDate())],
    ['yyyy', String(date.getUTCFullYear())],
    ['yy', pad(date.getUTCFullYear() % 100)],
    ['HH', pad(hour24)],
    ['H', String(hour24)],
    ['hh', pad(hour12)],
    ['h', String(hour12)],
    ['mm', pad(date.getUTCMinutes())],
    ['m', String(date.getUTCMinutes())],
    ['ss', pad(date.getUTCSeconds())],
    ['s', String(date.getUTCSeconds())],
    ['tt', hour24 < 12 ? 'AM' : 'PM'],
  ];
  let out = '';
  let i = 0;
  while (i < picture.length) {
    const quoted = picture.slice(i).match(/^'([^']*)'/);
    if (quoted) {
      out += quoted[1];
      i += quoted[0].length;
      continue;
    }
    const hit = tokens.find(([token]) => picture.startsWith(token, i));
    if (hit) {
      out += hit[1];
      i += hit[0].length;
    } else {
      out += picture[i];
      i += 1;
    }
  }
  return out;
}

export function formatNumericPicture(value: number, picture: string): string {
  const sections = picture.split(';');
  const section =
    value < 0 && sections[1]
      ? sections[1]
      : value === 0 && sections[2]
        ? sections[2]
        : (sections[0] ?? '0');
  if (!/[#0]/.test(section)) return section;
  const percent = section.includes('%');
  const scaled = percent ? value * 100 : value;
  const decimals = section.includes('.') ? (section.split('.')[1]?.match(/[#0]/g)?.length ?? 0) : 0;
  const grouping = section.includes(',');
  const fixed = Math.abs(scaled).toFixed(decimals);
  const [intPart = '0', fracPart] = fixed.split('.');
  const grouped = grouping ? intPart.replace(/\B(?=(\d{3})+(?!\d))/g, ',') : intPart;
  const number = fracPart !== undefined ? `${grouped}.${fracPart}` : grouped;
  const unquote = (text: string) => text.replace(/"([^"]*)"/g, '$1');
  const prefix = unquote(section.match(/^[^#0.,%]*/)?.[0] ?? '');
  const suffix = unquote(section.match(/[^#0.,%]*$/)?.[0] ?? '');
  const sign = value < 0 && !sections[1] ? '-' : '';
  return `${sign}${prefix}${number}${percent ? '%' : ''}${suffix}`;
}

export const ROMAN: Array<[number, string]> = [
  [1000, 'M'],
  [900, 'CM'],
  [500, 'D'],
  [400, 'CD'],
  [100, 'C'],
  [90, 'XC'],
  [50, 'L'],
  [40, 'XL'],
  [10, 'X'],
  [9, 'IX'],
  [5, 'V'],
  [4, 'IV'],
  [1, 'I'],
];

export function toRoman(value: number): string {
  if (!Number.isFinite(value) || value <= 0 || value >= 4000) return String(value);
  let rest = Math.floor(value);
  let out = '';
  for (const [amount, glyph] of ROMAN) {
    while (rest >= amount) {
      out += glyph;
      rest -= amount;
    }
  }
  return out;
}

export const CARD_WORDS = [
  'zero',
  'one',
  'two',
  'three',
  'four',
  'five',
  'six',
  'seven',
  'eight',
  'nine',
  'ten',
  'eleven',
  'twelve',
  'thirteen',
  'fourteen',
  'fifteen',
  'sixteen',
  'seventeen',
  'eighteen',
  'nineteen',
  'twenty',
];

export function applyGeneralFormat(text: string, format: string): string {
  const key = format.toLowerCase();
  const numeric = Number(text);
  switch (key) {
    case 'caps':
    case 'upper':
      return text.toUpperCase();
    case 'lower':
      return text.toLowerCase();
    case 'firstcap':
      return text.replace(/\b\p{L}/gu, (ch) => ch.toUpperCase());
    case 'roman':
      return Number.isFinite(numeric) ? toRoman(numeric) : text;
    case 'arabic':
      return text;
    case 'alphabetic': {
      if (!Number.isFinite(numeric) || numeric < 1) return text;
      let n = Math.floor(numeric);
      let out = '';
      while (n > 0) {
        n -= 1;
        out = String.fromCharCode(65 + (n % 26)) + out;
        n = Math.floor(n / 26);
      }
      return out;
    }
    case 'ordinal': {
      if (!Number.isFinite(numeric)) return text;
      const n = Math.floor(numeric);
      const suffix =
        n % 100 >= 11 && n % 100 <= 13 ? 'th' : (['th', 'st', 'nd', 'rd'][n % 10] ?? 'th');
      return `${n}${suffix}`;
    }
    case 'cardtext':
      return Number.isFinite(numeric) && CARD_WORDS[Math.floor(numeric)]
        ? (CARD_WORDS[Math.floor(numeric)] ?? text)
        : text;
    case 'hex':
      return Number.isFinite(numeric) ? Math.floor(numeric).toString(16).toUpperCase() : text;
    default:
      return text;
  }
}
