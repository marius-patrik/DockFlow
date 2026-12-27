/**
 * Document fields engine (Word parity §11): field catalogue, instruction
 * parser, evaluator, format switches, and document-JSON update.
 * Contract: docs/plans/document-fields.md. Pure; context is injected.
 */
import { FIELD_CATALOGUE } from './fields-catalogue';

export { FIELD_CATALOGUE };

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
function tokenize(text: string): string[] {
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

const MONTHS = [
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
const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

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

const ROMAN: Array<[number, string]> = [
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

const CARD_WORDS = [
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

/** Safe formula evaluator: arithmetic, comparisons, aggregate functions. */
export function evaluateFormula(expression: string, context: FieldContext): number {
  const values: Record<string, number[]> = {
    ABOVE: context.tableValues?.above ?? [],
    BELOW: context.tableValues?.below ?? [],
    LEFT: context.tableValues?.left ?? [],
    RIGHT: context.tableValues?.right ?? [],
  };
  let expr = expression.toUpperCase();
  expr = expr.replace(
    /\b(SUM|AVERAGE|COUNT|MIN|MAX|PRODUCT)\s*\(\s*(ABOVE|BELOW|LEFT|RIGHT)\s*\)/g,
    (_match, fn: string, range: string) => {
      const list = values[range] ?? [];
      const result =
        fn === 'SUM'
          ? list.reduce((a, b) => a + b, 0)
          : fn === 'COUNT'
            ? list.length
            : fn === 'AVERAGE'
              ? list.length
                ? list.reduce((a, b) => a + b, 0) / list.length
                : 0
              : fn === 'MIN'
                ? list.length
                  ? Math.min(...list)
                  : 0
                : fn === 'MAX'
                  ? list.length
                    ? Math.max(...list)
                    : 0
                  : list.reduce((a, b) => a * b, 1);
      return `(${result})`;
    },
  );
  const tokens = expr.match(/\d+(?:\.\d+)?|[A-Z]+|<=|>=|<>|[-+*/^%(),=<>&|!]/g) ?? [];
  let pos = 0;
  const peek = () => tokens[pos];
  const next = () => tokens[pos++];
  function parseComparison(): number {
    let left = parseAdditive();
    while (['=', '<>', '<', '>', '<=', '>='].includes(peek() ?? '')) {
      const op = next();
      const right = parseAdditive();
      left =
        op === '='
          ? Number(left === right)
          : op === '<>'
            ? Number(left !== right)
            : op === '<'
              ? Number(left < right)
              : op === '>'
                ? Number(left > right)
                : op === '<='
                  ? Number(left <= right)
                  : Number(left >= right);
    }
    return left;
  }
  function parseAdditive(): number {
    let left = parseMultiplicative();
    while (peek() === '+' || peek() === '-') {
      const op = next();
      const right = parseMultiplicative();
      left = op === '+' ? left + right : left - right;
    }
    return left;
  }
  function parseMultiplicative(): number {
    let left = parsePower();
    while (peek() === '*' || peek() === '/' || peek() === '%') {
      const op = next();
      const right = parsePower();
      left =
        op === '*' ? left * right : op === '/' ? (right === 0 ? 0 : left / right) : left % right;
    }
    return left;
  }
  function parsePower(): number {
    const base = parseUnary();
    if (peek() === '^') {
      next();
      return base ** parsePower();
    }
    return base;
  }
  function parseUnary(): number {
    if (peek() === '-') {
      next();
      return -parseUnary();
    }
    if (peek() === '+') {
      next();
      return parseUnary();
    }
    return parseAtom();
  }
  function parseAtom(): number {
    const token = next();
    if (token === undefined) return 0;
    if (token === '(') {
      const value = parseComparison();
      if (peek() === ')') next();
      return value;
    }
    if (/^\d/.test(token)) return Number(token);
    if (/^[A-Z]+$/.test(token)) {
      const args: number[] = [];
      if (peek() === '(') {
        next();
        if (peek() !== ')') {
          args.push(parseComparison());
          while (peek() === ',' || peek() === ';') {
            next();
            args.push(parseComparison());
          }
        }
        if (peek() === ')') next();
      }
      switch (token) {
        case 'SUM':
          return args.reduce((a, b) => a + b, 0);
        case 'AVERAGE':
          return args.length ? args.reduce((a, b) => a + b, 0) / args.length : 0;
        case 'COUNT':
          return args.length;
        case 'MIN':
          return args.length ? Math.min(...args) : 0;
        case 'MAX':
          return args.length ? Math.max(...args) : 0;
        case 'PRODUCT':
          return args.reduce((a, b) => a * b, 1);
        case 'ROUND':
          return Math.round((args[0] ?? 0) * 10 ** (args[1] ?? 0)) / 10 ** (args[1] ?? 0);
        case 'ABS':
          return Math.abs(args[0] ?? 0);
        case 'INT':
          return Math.floor(args[0] ?? 0);
        case 'MOD':
          return (args[1] ?? 0) === 0 ? 0 : (args[0] ?? 0) % (args[1] ?? 1);
        case 'SIGN':
          return Math.sign(args[0] ?? 0);
        case 'DEFINED':
          return 0;
        default:
          return 0;
      }
    }
    return 0;
  }
  const result = parseComparison();
  return Number.isFinite(result) ? result : 0;
}

function property(context: FieldContext, key: string): string {
  const value = context.properties?.[key] ?? context.customProperties?.[key];
  return value === undefined ? '' : String(value);
}

function dateValue(context: FieldContext, key?: string): Date {
  const raw = key ? property(context, key) : context.now;
  const date = raw ? new Date(raw) : new Date();
  return Number.isNaN(date.getTime()) ? new Date() : date;
}

function compareValues(left: string, op: string, right: string): boolean {
  const ln = Number(left);
  const rn = Number(right);
  const numeric =
    left.trim() !== '' && right.trim() !== '' && Number.isFinite(ln) && Number.isFinite(rn);
  const a = numeric ? ln : left.toLowerCase();
  const b = numeric ? rn : right.toLowerCase();
  switch (op) {
    case '=':
      return a === b;
    case '<>':
      return a !== b;
    case '<':
      return a < b;
    case '>':
      return a > b;
    case '<=':
      return a <= b;
    case '>=':
      return a >= b;
    default:
      return false;
  }
}

const STATUS_ONLY = new Set([
  'EMBED',
  'LINK',
  'SHAPE',
  'DATABASE',
  'INCLUDETEXT',
  'INCLUDEPICTURE',
  'BARCODE',
  'DISPLAYBARCODE',
  'MERGEBARCODE',
  'PRINT',
  'PRIVATE',
]);
const HIDDEN = new Set(['TA', 'TC', 'XE', 'RD', 'NEXT']);

export function evaluateField(instruction: string, context: FieldContext = {}): string {
  const parsed = parseFieldInstruction(instruction);
  const { name, args, switches } = parsed;
  if (!name) return '';
  const entry = FIELD_CATALOGUE.find((item) => item.name === name);
  if (!entry) return `Error! Unknown field: ${name}`;
  if (STATUS_ONLY.has(name)) return `[${name}: ${entry.note ?? 'not executed'}]`;
  if (HIDDEN.has(name)) return '';

  const resolveArg = (arg: string | undefined): string => {
    if (arg === undefined) return '';
    const nested = arg.match(/^\{\s*(.+?)\s*\}$/s);
    return nested ? evaluateField(nested[1] ?? '', context) : arg;
  };
  context.seqCounters ??= {};
  const counters = context.seqCounters;
  const bump = (key: string, reset?: number) => {
    counters[key] = reset !== undefined ? reset : (counters[key] ?? 0) + 1;
    return counters[key] ?? 0;
  };

  let result = '';
  switch (name) {
    case 'DATE':
      result = formatDatePicture(dateValue(context), String(switches['@'] ?? 'dd MMMM yyyy'));
      break;
    case 'TIME':
      result = formatDatePicture(dateValue(context), String(switches['@'] ?? 'HH:mm'));
      break;
    case 'CREATEDATE':
      result = formatDatePicture(
        dateValue(context, 'createDate'),
        String(switches['@'] ?? 'dd MMMM yyyy'),
      );
      break;
    case 'SAVEDATE':
      result = formatDatePicture(
        dateValue(context, 'saveDate'),
        String(switches['@'] ?? 'dd MMMM yyyy'),
      );
      break;
    case 'PRINTDATE':
      result = formatDatePicture(
        dateValue(context, 'printDate'),
        String(switches['@'] ?? 'dd MMMM yyyy'),
      );
      break;
    case 'EDITTIME':
      result = String(Number(property(context, 'editMinutes')) || 0);
      break;
    case 'AUTHOR':
      result = property(context, 'author');
      break;
    case 'TITLE':
      result = property(context, 'title');
      break;
    case 'SUBJECT':
      result = property(context, 'subject');
      break;
    case 'KEYWORDS':
      result = property(context, 'keywords');
      break;
    case 'COMMENTS':
      result = property(context, 'comments');
      break;
    case 'LASTSAVEDBY':
      result = property(context, 'lastSavedBy');
      break;
    case 'REVNUM':
      result = property(context, 'revNum') || '1';
      break;
    case 'FILENAME':
      result = switches.p
        ? property(context, 'filePath') || property(context, 'filename')
        : property(context, 'filename');
      break;
    case 'TEMPLATE':
      result = switches.p
        ? property(context, 'templatePath') || property(context, 'template')
        : property(context, 'template');
      break;
    case 'FILESIZE': {
      const bytes = Number(property(context, 'fileSize')) || 0;
      result = String(
        switches.m ? Math.round(bytes / 1_048_576) : switches.k ? Math.round(bytes / 1024) : bytes,
      );
      break;
    }
    case 'DOCPROPERTY':
      result = property(context, resolveArg(args[0]));
      break;
    case 'INFO':
      result = property(context, resolveArg(args[0]).toLowerCase());
      break;
    case 'DOCVARIABLE':
      result = context.variables?.[resolveArg(args[0])] ?? '';
      break;
    case 'USERNAME':
      result = context.user?.name ?? '';
      break;
    case 'USERINITIALS':
      result = context.user?.initials ?? '';
      break;
    case 'USERADDRESS':
      result = context.user?.address ?? '';
      break;
    case 'NUMWORDS':
      result = String(context.counts?.words ?? 0);
      break;
    case 'NUMCHARS':
      result = String(context.counts?.chars ?? 0);
      break;
    case 'NUMPAGES':
      result = String(context.counts?.pages ?? 1);
      break;
    case 'SECTIONPAGES':
      result = String(context.counts?.sectionPages ?? context.counts?.pages ?? 1);
      break;
    case 'PAGE':
      result = String(context.page ?? 1);
      break;
    case 'SECTION':
      result = String(context.section ?? 1);
      break;
    case 'QUOTE':
      result = resolveArg(args.join(' '));
      break;
    case 'COMPARE':
      result = compareValues(resolveArg(args[0]), '=', resolveArg(args[1])) ? '1' : '0';
      break;
    case 'IF': {
      const [left, op, right, whenTrue, whenFalse] = args;
      result = compareValues(resolveArg(left), op ?? '=', resolveArg(right))
        ? resolveArg(whenTrue)
        : resolveArg(whenFalse);
      break;
    }
    case 'FORMULA':
      result = String(evaluateFormula(args[0] ?? '', context));
      break;
    case 'SYMBOL': {
      const code = resolveArg(args[0]);
      const value = code.toLowerCase().startsWith('0x') ? Number.parseInt(code, 16) : Number(code);
      result = Number.isFinite(value) && value > 0 ? String.fromCodePoint(value) : '';
      break;
    }
    case 'EQ':
      result = resolveArg(args.join(' '));
      break;
    case 'ADVANCE':
      result = '';
      break;
    case 'SET': {
      const bookmark = resolveArg(args[0]);
      if (bookmark) {
        context.bookmarks ??= {};
        context.bookmarks[bookmark] = { text: resolveArg(args.slice(1).join(' ')) };
      }
      result = '';
      break;
    }
    case 'ASK': {
      const bookmark = resolveArg(args[0]);
      const answer = context.answers?.[bookmark] ?? String(switches.d ?? '');
      if (bookmark) {
        context.bookmarks ??= {};
        context.bookmarks[bookmark] = { text: answer };
      }
      result = '';
      break;
    }
    case 'FILLIN': {
      const prompt = resolveArg(args[0]);
      result = context.answers?.[prompt] ?? String(switches.d ?? '');
      break;
    }
    case 'REF': {
      const bookmark = context.bookmarks?.[resolveArg(args[0])];
      if (!bookmark) result = 'Error! Reference source not found.';
      else if (switches.n || switches.r || switches.w)
        result = bookmark.paragraphNumber ?? bookmark.text;
      else if (switches.p) result = (bookmark.page ?? 1) < (context.page ?? 1) ? 'above' : 'below';
      else result = bookmark.text;
      break;
    }
    case 'PAGEREF': {
      const bookmark = context.bookmarks?.[resolveArg(args[0])];
      result = bookmark
        ? switches.p
          ? (bookmark.page ?? 1) < (context.page ?? 1)
            ? 'above'
            : 'below'
          : String(bookmark.page ?? 1)
        : 'Error! Reference source not found.';
      break;
    }
    case 'NOTEREF': {
      const bookmark = resolveArg(args[0]);
      const note = context.notes?.[bookmark];
      result = note === undefined ? 'Error! Reference source not found.' : String(note);
      break;
    }
    case 'STYLEREF':
      result = context.styleRefs?.[resolveArg(args[0])] ?? '';
      break;
    case 'HYPERLINK':
      result = resolveArg(args[1]) || resolveArg(args[0]);
      break;
    case 'AUTOTEXT':
      result = context.autoText?.[resolveArg(args[0])] ?? '';
      break;
    case 'AUTOTEXTLIST': {
      const style = String(switches.s ?? '');
      result = context.autoText?.[style] ?? Object.values(context.autoText ?? {})[0] ?? '';
      break;
    }
    case 'SEQ': {
      const id = resolveArg(args[0]) || 'Sequence';
      const key = `seq:${id.toLowerCase()}`;
      const value = switches.c
        ? (counters[key] ?? 0)
        : bump(key, switches.r !== undefined ? Number(switches.r) : undefined);
      result = switches.h ? '' : switches.s ? `${context.section ?? 1}-${value}` : String(value);
      break;
    }
    case 'LISTNUM': {
      const level = Number(switches.l ?? 1) || 1;
      const name2 = resolveArg(args[0]) || 'List';
      for (let deeper = level + 1; deeper <= 9; deeper += 1)
        counters[`list:${name2}:${deeper}`] = 0;
      const parts: number[] = [];
      for (let l = 1; l <= level; l += 1) {
        parts.push(l === level ? bump(`list:${name2}:${l}`) : counters[`list:${name2}:${l}`] || 1);
      }
      result = parts.join('.');
      break;
    }
    case 'AUTONUM':
      result = `${bump('autonum')}.`;
      break;
    case 'AUTONUMLGL':
      result = `${bump('autonumlgl')}.`;
      break;
    case 'AUTONUMOUT':
      result = String(bump('autonumout'));
      break;
    case 'BIDIOUTLINE':
      result = String(context.page ?? 1);
      break;
    case 'MERGEFIELD': {
      const value = context.mergeRecord?.[resolveArg(args[0])] ?? '';
      result = `${switches.b && value ? String(switches.b) : ''}${value}${switches.f && value ? String(switches.f) : ''}`;
      break;
    }
    case 'MERGEREC':
      result = String(context.mergeRecordNumber ?? 1);
      break;
    case 'MERGESEQ':
      result = String(context.mergeSequence ?? context.mergeRecordNumber ?? 1);
      break;
    case 'NEXTIF':
    case 'SKIPIF':
      result = '';
      break;
    case 'ADDRESSBLOCK': {
      const record = context.mergeRecord ?? {};
      const lines = [
        [record.FirstName, record.LastName].filter(Boolean).join(' ') || record.Name || '',
        record.Company ?? '',
        record.Address ?? record.Street ?? '',
        [record.PostalCode, record.City].filter(Boolean).join(' '),
        record.Country ?? '',
      ].filter(Boolean);
      result = lines.join('\n');
      break;
    }
    case 'GREETINGLINE': {
      const record = context.mergeRecord ?? {};
      const name2 =
        [record.FirstName, record.LastName].filter(Boolean).join(' ') || record.Name || '';
      result = name2 ? `Dear ${name2},` : String(switches.e ?? 'Dear Sir or Madam,');
      break;
    }
    case 'GOTOBUTTON':
      result = resolveArg(args.slice(1).join(' ')) || resolveArg(args[0]);
      break;
    case 'MACROBUTTON':
      result = resolveArg(args.slice(1).join(' ')) || resolveArg(args[0]);
      break;
    case 'FORMTEXT':
      result = context.answers?.[resolveArg(args[0])] ?? resolveArg(args[1]);
      break;
    case 'FORMCHECKBOX':
      result = context.answers?.[resolveArg(args[0])] === 'true' ? '☑' : '☐';
      break;
    case 'FORMDROPDOWN':
      result = context.answers?.[resolveArg(args[0])] ?? resolveArg(args[1]);
      break;
    case 'TOC':
    case 'INDEX':
    case 'TOA':
    case 'BIBLIOGRAPHY':
      result =
        context.generated?.[name.toLowerCase()] ?? `[${name}: generated by the References tab]`;
      break;
    case 'CITATION':
      result = context.generated?.citation ?? `[${resolveArg(args[0]) || 'Citation'}]`;
      break;
    default:
      result = '';
  }

  if (switches['#'] !== undefined && result.trim() !== '' && Number.isFinite(Number(result))) {
    result = formatNumericPicture(Number(result), String(switches['#']));
  }
  if (switches['*'] !== undefined) {
    result = applyGeneralFormat(result, String(switches['*']));
  }
  return result;
}

export function defaultFieldInstruction(name: string): string {
  const samples: Record<string, string> = {
    DATE: 'DATE \\@ "dd MMMM yyyy"',
    TIME: 'TIME \\@ "HH:mm"',
    PAGE: 'PAGE',
    NUMPAGES: 'NUMPAGES',
    REF: 'REF Bookmark \\h',
    PAGEREF: 'PAGEREF Bookmark \\h',
    SEQ: 'SEQ Figure \\* ARABIC',
    IF: 'IF { MERGEFIELD City } = "Bratislava" "home" "away"',
    FORMULA: '=SUM(ABOVE) \\# "#,##0.00"',
    HYPERLINK: 'HYPERLINK "https://example.com" "Example"',
    MERGEFIELD: 'MERGEFIELD FirstName',
    DOCPROPERTY: 'DOCPROPERTY Title',
    DOCVARIABLE: 'DOCVARIABLE Name',
    SET: 'SET Bookmark "value"',
    ASK: 'ASK Bookmark "Prompt" \\d "default"',
    FILLIN: 'FILLIN "Prompt" \\d "default"',
    SYMBOL: 'SYMBOL 169',
    LISTNUM: 'LISTNUM \\l 1',
    STYLEREF: 'STYLEREF "Heading 1"',
    QUOTE: 'QUOTE "literal text"',
  };
  return samples[name.toUpperCase()] ?? name.toUpperCase();
}

export interface CollectedField {
  field: DocumentField;
  blockIndex: number;
  index: number;
}

type DocNode = {
  type?: string;
  attrs?: Record<string, unknown>;
  content?: DocNode[];
  [key: string]: unknown;
};

export function collectFields(doc: unknown): CollectedField[] {
  const found: CollectedField[] = [];
  const root = (doc ?? {}) as DocNode;
  const walk = (node: DocNode, blockIndex: number) => {
    if (node.type === 'field') {
      found.push({ field: normalizeField(node.attrs), blockIndex, index: found.length });
    }
    for (const child of node.content ?? []) walk(child, blockIndex);
  };
  (root.content ?? []).forEach((block, index) => {
    walk(block, index);
  });
  return found;
}

export interface FieldUpdateReport {
  instruction: string;
  before: string;
  after: string;
  locked: boolean;
}

/** Update every field in doc JSON; locked fields keep their result. */
export function updateAllFields(
  doc: unknown,
  context: FieldContext = {},
): { doc: unknown; report: FieldUpdateReport[] } {
  const clone = JSON.parse(JSON.stringify(doc ?? { type: 'doc', content: [] })) as DocNode;
  const ctx: FieldContext = {
    ...context,
    bookmarks: { ...(context.bookmarks ?? {}) },
    seqCounters: { ...(context.seqCounters ?? {}) },
  };
  const report: FieldUpdateReport[] = [];
  const walk = (node: DocNode) => {
    if (node.type === 'field') {
      const field = normalizeField(node.attrs);
      let after = field.result;
      if (!field.locked) {
        after = evaluateField(field.instruction, ctx);
        const parsed = parseFieldInstruction(field.instruction);
        const general = String(parsed.switches['*'] ?? '').toLowerCase();
        if (general === 'mergeformat' && field.result) {
          if (field.result === field.result.toUpperCase()) after = after.toUpperCase();
          else if (field.result === field.result.toLowerCase()) after = after.toLowerCase();
        }
      }
      node.attrs = {
        ...node.attrs,
        instruction: field.instruction,
        result: after,
        locked: field.locked,
      };
      report.push({
        instruction: field.instruction,
        before: field.result,
        after,
        locked: field.locked,
      });
    }
    for (const child of node.content ?? []) walk(child);
  };
  walk(clone);
  return { doc: clone, report };
}

export function fieldNavigation(count: number, current: number, direction: 1 | -1): number {
  if (count <= 0) return -1;
  if (current < 0) return direction === 1 ? 0 : count - 1;
  return (current + direction + count) % count;
}

/** Typst clause for export: live page counters, escaped result otherwise. */
export function fieldTypst(field: DocumentField): string {
  const { name } = parseFieldInstruction(field.instruction);
  if (name === 'PAGE') return '#context counter(page).display()';
  if (name === 'NUMPAGES') return '#context counter(page).final().first()';
  return `#text(${JSON.stringify(field.result)})`;
}

export function fieldCatalogue() {
  return { categories: FIELD_CATEGORIES, fields: FIELD_CATALOGUE };
}
