/**
 * Document §8 Mailings merge-field formatting switches.
 * Pure and junk-tolerant: evaluates the Word field switches a merge
 * template can carry — `\#` numeric picture, `\@` date-time picture,
 * `\*` general format (Caps/FirstCap/Upper/Lower/Ordinal/CardText/
 * DollarText/Roman/Alphabetic), `\b` text before and `\f` text after
 * a non-empty result. The docx round-trip preserves these switches;
 * this engine is what a merge run applies them through, so
 * `«Price \# "$#,##0.00"»` and `{{Due \@ "d. MMMM yyyy"}}` render
 * formatted instead of looking up a field with that whole name.
 * Nothing is silently dropped: unknown switches, unsupported
 * formats, non-numeric/non-date values and missing fields all
 * surface in `issues`, and an unformattable value is kept verbatim.
 */

export interface FieldSwitch {
  /** Switch letter/symbol without the backslash, lower-cased (`#`, `@`, `*`, `b`, `f`, …). */
  name: string;
  /** Quoted or bare argument, or null for a flag switch (`\!`). */
  value: string | null;
}

export interface ParsedMergeField {
  field: string;
  switches: FieldSwitch[];
  issues: string[];
}

export interface FieldFormatResult {
  text: string;
  issues: string[];
}

export interface FieldFormatOptions {
  /** BCP-47 locale for month/day names in `\@` pictures. Default `en`. */
  locale?: string;
  /** How an ambiguous `a/b/yyyy` date reads. Default `dmy`. */
  dateOrder?: 'dmy' | 'mdy';
  /** Value for `{{MergeRecord}}` placeholders. Default 1. */
  recordNumber?: number;
}

export interface FormattedFieldsResult {
  text: string;
  /** Field names referenced, in first-use order. */
  fields: string[];
  issues: string[];
}

const MAX_TEMPLATE = 200_000;
const MAX_RAW = 2_000;

const dedupe = (issues: string[]): string[] => [...new Set(issues)];

const fold = (value: string) =>
  value
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');

const VALUE_SWITCHES = new Set(['#', '@', '*', 'b', 'f']);

/** Split an instruction into tokens, keeping quoted runs together. */
function tokenize(instruction: string): string[] {
  const tokens: string[] = [];
  let i = 0;
  while (i < instruction.length) {
    while (i < instruction.length && /\s/.test(instruction[i] as string)) i++;
    if (i >= instruction.length) break;
    if (instruction[i] === '"') {
      const end = instruction.indexOf('"', i + 1);
      if (end === -1) {
        tokens.push(instruction.slice(i));
        break;
      }
      tokens.push(instruction.slice(i, end + 1));
      i = end + 1;
    } else {
      let j = i;
      while (j < instruction.length && !/\s/.test(instruction[j] as string)) j++;
      tokens.push(instruction.slice(i, j));
      i = j;
    }
  }
  return tokens;
}

const unquote = (token: string): string =>
  token.length >= 2 && token.startsWith('"') && token.endsWith('"')
    ? token.slice(1, -1).replace(/""/g, '"')
    : token;

/**
 * Parse a merge-field instruction: the inside of `«…»` / `{{…}}`, or a
 * full Word instruction (`MERGEFIELD Price \# "$#,##0.00"`). The first
 * token is the field name (quote it when it contains spaces); the
 * rest are `\x` switches with an optional quoted/bare argument.
 */
export function parseMergeFieldInstruction(value: unknown): ParsedMergeField {
  const instruction = typeof value === 'string' ? value.trim().slice(0, MAX_RAW) : '';
  const tokens = tokenize(instruction);
  const issues: string[] = [];
  if (tokens[0]?.toUpperCase() === 'MERGEFIELD') tokens.shift();
  const field = unquote(tokens.shift() ?? '');
  if (!field) issues.push('missing-field-name');
  const switches: FieldSwitch[] = [];
  const seen = new Set<string>();
  for (let i = 0; i < tokens.length; i++) {
    const token = tokens[i] as string;
    const match = token.match(/^\\(.)$/);
    if (!match) {
      issues.push(`unexpected-token:${unquote(token).slice(0, 40)}`);
      continue;
    }
    const name = (match[1] as string).toLowerCase();
    if (seen.has(name)) issues.push(`duplicate-switch:${name}`);
    seen.add(name);
    let switchValue: string | null = null;
    if (VALUE_SWITCHES.has(name)) {
      const next = tokens[i + 1];
      if (next !== undefined && !/^\\.$/.test(next)) {
        switchValue = unquote(next);
        i++;
      } else issues.push(`missing-switch-value:${name}`);
    }
    switches.push({ name, value: switchValue });
  }
  return { field, switches, issues: dedupe(issues) };
}

/** Last occurrence of a switch wins (duplicates are named at parse). */
function lastSwitch(switches: FieldSwitch[], name: string): FieldSwitch | undefined {
  for (let i = switches.length - 1; i >= 0; i--) {
    if (switches[i]?.name === name) return switches[i];
  }
  return undefined;
}

/* ------------------------------------------------------------------ */
/* Numeric picture (\#)                                                */
/* ------------------------------------------------------------------ */

/**
 * Recipient numbers arrive as text in either convention: `1,234.50`,
 * `1 234,50`, `1.234,50`, `(99)`, `50%`, `$42`. Normalise to a
 * number, or null when the text is not numeric at all.
 */
export function parseMergeNumber(raw: string): number | null {
  let text = raw.trim().replace(/[\s\u00a0\u202f\u2009']/g, '');
  if (!text) return null;
  let sign = 1;
  if (/^\(.*\)$/.test(text)) {
    sign = -1;
    text = text.slice(1, -1).trim();
  }
  let percent = false;
  if (text.endsWith('%')) {
    percent = true;
    text = text.slice(0, -1).trim();
  }
  text = text.replace(/[$€£¥]/g, '').trim();
  if (text.startsWith('-') || text.startsWith('+')) {
    if (text.startsWith('-')) sign = -sign;
    text = text.slice(1);
  }
  if (!/^[\d.,]+$/.test(text)) return null;
  const lastComma = text.lastIndexOf(',');
  const lastDot = text.lastIndexOf('.');
  let normalized: string;
  if (lastComma !== -1 && lastDot !== -1) {
    const decimal = Math.max(lastComma, lastDot);
    normalized = `${text.slice(0, decimal).replace(/[.,]/g, '')}.${text.slice(decimal + 1)}`;
  } else if (lastComma !== -1) {
    normalized = /^\d{1,3}(,\d{3})+$/.test(text) ? text.replace(/,/g, '') : text.replace(',', '.');
  } else if (lastDot !== -1 && /^\d{1,3}(\.\d{3})+$/.test(text)) {
    normalized = text.replace(/\./g, '');
  } else normalized = text;
  const value = Number(normalized);
  if (!Number.isFinite(value)) return null;
  return (sign * value) / (percent ? 100 : 1);
}

/** Split a picture into `positive;negative;zero` sections. */
function pictureSections(picture: string): string[] {
  const sections: string[] = [];
  let current = '';
  let quote: string | null = null;
  for (const ch of picture) {
    if (quote) {
      current += ch;
      if (ch === quote) quote = null;
    } else if (ch === '"' || ch === "'") {
      quote = ch;
      current += ch;
    } else if (ch === ';') {
      sections.push(current);
      current = '';
    } else current += ch;
  }
  sections.push(current);
  return sections;
}

/** Literal text of a picture fragment: quoted runs unquoted, rest as-is. */
function pictureLiteral(fragment: string): string {
  return fragment.replace(/"([^"]*)"|'([^']*)'/g, (_m, a?: string, b?: string) => a ?? b ?? '');
}

function formatNumericSection(value: number, section: string): string {
  const core = section.match(/[0#?,.]+/);
  if (!core || core.index === undefined) return pictureLiteral(section);
  const pattern = core[0];
  const prefix = pictureLiteral(section.slice(0, core.index));
  const suffix = pictureLiteral(section.slice(core.index + pattern.length));
  const scaled = section.includes('%') ? value * 100 : value;
  const [intPattern = '', fracPattern = ''] = pattern.split('.');
  const decimals = fracPattern.length;
  const factor = 10 ** decimals;
  const rounded = Math.round(Math.abs(scaled) * factor) / factor;
  const fixed = rounded.toFixed(decimals);
  const [intDigits = '0', fracDigits = ''] = fixed.split('.');
  const minInt = (intPattern.match(/0/g) ?? []).length;
  const alignInt = (intPattern.match(/\?/g) ?? []).length;
  let intText = intDigits.padStart(minInt, '0');
  if (intPattern.includes(',')) {
    intText = intText.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  }
  if (alignInt > intText.replace(/,/g, '').length) {
    intText = intText.padStart(alignInt + (intText.match(/,/g) ?? []).length, ' ');
  }
  let fracText = '';
  if (decimals > 0) {
    let kept = fracDigits;
    while (kept.length > 0 && fracPattern[kept.length - 1] === '#' && kept.endsWith('0')) {
      kept = kept.slice(0, -1);
    }
    const alignFrac = (fracPattern.match(/\?/g) ?? []).length;
    fracText = kept.padEnd(Math.min(alignFrac, decimals), ' ');
    if (fracText.trim()) fracText = `.${fracText}`;
    else if (alignFrac > 0) fracText = ` ${fracText}`;
  }
  return `${prefix}${intText}${fracText}${suffix}`;
}

export function formatNumericPicture(value: number, picture: string): FieldFormatResult {
  const sections = pictureSections(picture);
  const positive = sections[0] ?? '0';
  const roundedZero =
    Math.round(
      Math.abs(value) * 10 ** ((positive.split('.')[1] ?? '').match(/[0#?]/g) ?? []).length,
    ) === 0;
  if (value < 0 && !roundedZero) {
    const negative = sections[1];
    return {
      text:
        negative === undefined
          ? `-${formatNumericSection(-value, positive)}`
          : formatNumericSection(-value, negative),
      issues: [],
    };
  }
  if (roundedZero && sections[2] !== undefined) {
    return { text: formatNumericSection(0, sections[2]), issues: [] };
  }
  return { text: formatNumericSection(Math.abs(value), positive), issues: [] };
}

/* ------------------------------------------------------------------ */
/* Date-time picture (\@)                                              */
/* ------------------------------------------------------------------ */

const MONTH_NAMES: Record<string, number> = {
  jan: 0,
  january: 0,
  feb: 1,
  february: 1,
  mar: 2,
  march: 2,
  apr: 3,
  april: 3,
  may: 4,
  jun: 5,
  june: 5,
  jul: 6,
  july: 6,
  aug: 7,
  august: 7,
  sep: 8,
  sept: 8,
  september: 8,
  oct: 9,
  october: 9,
  nov: 10,
  november: 10,
  dec: 11,
  december: 11,
  led: 0,
  leden: 0,
  uno: 1,
  unor: 1,
  bre: 2,
  brezen: 2,
  dub: 3,
  duben: 3,
  kve: 4,
  kveten: 4,
  cer: 5,
  cerven: 5,
  cvc: 6,
  cervenec: 6,
  srp: 7,
  srpen: 7,
  zar: 8,
  zari: 8,
  rij: 9,
  rijen: 9,
  lis: 10,
  listopad: 10,
  pro: 11,
  prosinec: 11,
  januar: 0,
  februar: 1,
  marec: 2,
  maj: 4,
};

function makeUtcDate(
  year: number,
  month: number,
  day: number,
  hour = 0,
  minute = 0,
  second = 0,
): Date | null {
  if (month < 0 || month > 11 || day < 1 || day > 31 || hour > 23 || minute > 59 || second > 59) {
    return null;
  }
  const date = new Date(Date.UTC(year, month, day, hour, minute, second));
  return date.getUTCFullYear() === year && date.getUTCMonth() === month && date.getUTCDate() === day
    ? date
    : null;
}

/**
 * Recipient dates arrive as ISO, `d.m.yyyy`, `a/b/yyyy` (order per
 * options), or `12 Jan 2026` / `Jan 12, 2026`, with an optional time.
 * Parsed as UTC so a picture renders the same on every machine.
 */
export function parseMergeDate(raw: string, options: FieldFormatOptions = {}): Date | null {
  const text = raw.trim();
  if (!text) return null;
  const time = text.match(/(\d{1,2}):(\d{2})(?::(\d{2}))?\s*(am|pm)?/i);
  const plainHour = time ? Number(time[1]) : 0;
  const finalHour = time?.[4]
    ? (plainHour % 12) + (time[4].toLowerCase() === 'pm' ? 12 : 0)
    : plainHour;
  const minute = time ? Number(time[2]) : 0;
  const second = time?.[3] ? Number(time[3]) : 0;

  let match = text.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (match) {
    return makeUtcDate(
      Number(match[1]),
      Number(match[2]) - 1,
      Number(match[3]),
      finalHour,
      minute,
      second,
    );
  }
  match = text.match(/^(\d{1,2})\.(\d{1,2})\.(\d{4})/);
  if (match) {
    return makeUtcDate(
      Number(match[3]),
      Number(match[2]) - 1,
      Number(match[1]),
      finalHour,
      minute,
      second,
    );
  }
  match = text.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/);
  if (match) {
    const a = Number(match[1]);
    const b = Number(match[2]);
    const dayFirst = a > 12 || (b <= 12 && options.dateOrder !== 'mdy');
    return makeUtcDate(
      Number(match[3]),
      (dayFirst ? b : a) - 1,
      dayFirst ? a : b,
      finalHour,
      minute,
      second,
    );
  }
  const named =
    text.match(/(\d{1,2})\.?\s+([A-Za-zÀ-ž]+)\s+(\d{4})/) ??
    text.match(/([A-Za-zÀ-ž]+)\s+(\d{1,2}),?\s+(\d{4})/);
  if (named) {
    const dayFirst = /^\d/.test(named[0]);
    const monthName = fold(dayFirst ? (named[2] as string) : (named[1] as string));
    const month = MONTH_NAMES[monthName] ?? MONTH_NAMES[monthName.slice(0, 3)];
    if (month === undefined) return null;
    return makeUtcDate(
      Number(named[3]),
      month,
      Number(dayFirst ? named[1] : named[2]),
      finalHour,
      minute,
      second,
    );
  }
  return null;
}

export function formatDatePicture(
  date: Date,
  picture: string,
  options: FieldFormatOptions = {},
): string {
  const locale = options.locale ?? 'en';
  const name = (opts: Intl.DateTimeFormatOptions) =>
    new Intl.DateTimeFormat(locale, { ...opts, timeZone: 'UTC' }).format(date);
  const pad = (n: number) => String(n).padStart(2, '0');
  const hour24 = date.getUTCHours();
  const hour12 = hour24 % 12 === 0 ? 12 : hour24 % 12;
  const tokens: [string, string][] = [
    ['yyyy', String(date.getUTCFullYear())],
    ['yy', pad(date.getUTCFullYear() % 100)],
    ['MMMM', name({ month: 'long' })],
    ['MMM', name({ month: 'short' })],
    ['MM', pad(date.getUTCMonth() + 1)],
    ['M', String(date.getUTCMonth() + 1)],
    ['dddd', name({ weekday: 'long' })],
    ['ddd', name({ weekday: 'short' })],
    ['dd', pad(date.getUTCDate())],
    ['d', String(date.getUTCDate())],
    ['HH', pad(hour24)],
    ['H', String(hour24)],
    ['hh', pad(hour12)],
    ['h', String(hour12)],
    ['mm', pad(date.getUTCMinutes())],
    ['m', String(date.getUTCMinutes())],
    ['ss', pad(date.getUTCSeconds())],
    ['s', String(date.getUTCSeconds())],
    ['AM/PM', hour24 < 12 ? 'AM' : 'PM'],
    ['tt', hour24 < 12 ? 'AM' : 'PM'],
    ['t', hour24 < 12 ? 'A' : 'P'],
  ];
  let out = '';
  let i = 0;
  while (i < picture.length) {
    const ch = picture[i] as string;
    if (ch === '"' || ch === "'") {
      const end = picture.indexOf(ch, i + 1);
      if (end === -1) {
        out += picture.slice(i + 1);
        break;
      }
      out += picture.slice(i + 1, end);
      i = end + 1;
      continue;
    }
    const token = tokens.find(([pattern]) => picture.startsWith(pattern, i));
    if (token) {
      out += token[1];
      i += token[0].length;
    } else {
      out += ch;
      i++;
    }
  }
  return out;
}

/* ------------------------------------------------------------------ */
/* General format (\*)                                                 */
/* ------------------------------------------------------------------ */

const ONES = [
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
];
const TENS = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'];
const SCALES = ['', 'thousand', 'million', 'billion', 'trillion'];

function cardinalWords(value: number): string | null {
  if (!Number.isInteger(value) || Math.abs(value) >= 10 ** 15) return null;
  if (value === 0) return 'zero';
  const under1000 = (n: number): string => {
    const parts: string[] = [];
    if (n >= 100) parts.push(`${ONES[Math.floor(n / 100)]} hundred`);
    const rest = n % 100;
    if (rest >= 20) {
      parts.push(TENS[Math.floor(rest / 10)] + (rest % 10 ? `-${ONES[rest % 10]}` : ''));
    } else if (rest > 0) parts.push(ONES[rest] as string);
    return parts.join(' ');
  };
  const groups: string[] = [];
  let rest = Math.abs(value);
  let scale = 0;
  while (rest > 0) {
    const group = rest % 1000;
    if (group > 0) groups.unshift(`${under1000(group)}${SCALES[scale] ? ` ${SCALES[scale]}` : ''}`);
    rest = Math.floor(rest / 1000);
    scale++;
  }
  return `${value < 0 ? 'negative ' : ''}${groups.join(' ')}`;
}

function romanNumeral(value: number): string | null {
  if (!Number.isInteger(value) || value < 1 || value > 3999) return null;
  const table: [number, string][] = [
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
  let rest = value;
  let out = '';
  for (const [amount, glyph] of table) {
    while (rest >= amount) {
      out += glyph;
      rest -= amount;
    }
  }
  return out;
}

function ordinalFormat(text: string): FieldFormatResult {
  const value = parseMergeNumber(text);
  if (value === null || !Number.isInteger(value)) {
    return { text, issues: [`not-an-integer:${text.slice(0, 40)}`] };
  }
  const abs = Math.abs(value);
  const suffix =
    abs % 100 >= 11 && abs % 100 <= 13 ? 'th' : (['th', 'st', 'nd', 'rd'][abs % 10] ?? 'th');
  return { text: `${value}${suffix}`, issues: [] };
}

function applyNumericGeneralFormat(text: string, kind: string): FieldFormatResult | null {
  switch (kind) {
    case 'ordinal':
      return ordinalFormat(text);
    case 'cardtext': {
      const value = parseMergeNumber(text);
      const words = value === null ? null : cardinalWords(Math.trunc(value));
      if (value === null || words === null) {
        return { text, issues: [`not-a-number:${text.slice(0, 40)}`] };
      }
      const fraction = Math.abs(value) % 1;
      if (fraction === 0) return { text: words, issues: [] };
      const digits = String(Math.round(fraction * 100)).padStart(2, '0');
      return {
        text: `${words} point ${[...digits].map((d) => ONES[Number(d)]).join(' ')}`,
        issues: [],
      };
    }
    case 'dollartext': {
      const value = parseMergeNumber(text);
      const words = value === null ? null : cardinalWords(Math.trunc(Math.abs(value)));
      if (value === null || words === null) {
        return { text, issues: [`not-a-number:${text.slice(0, 40)}`] };
      }
      const cents = Math.round((Math.abs(value) % 1) * 100);
      return {
        text: `${value < 0 ? 'negative ' : ''}${words} and ${String(cents).padStart(2, '0')}/100`,
        issues: [],
      };
    }
    case 'roman': {
      const value = parseMergeNumber(text);
      const roman = value === null ? null : romanNumeral(value);
      return roman === null
        ? { text, issues: [`roman-out-of-range:${text.slice(0, 40)}`] }
        : { text: roman, issues: [] };
    }
    case 'alphabetic': {
      const value = parseMergeNumber(text);
      if (value === null || !Number.isInteger(value) || value < 1) {
        return { text, issues: [`not-a-positive-integer:${text.slice(0, 40)}`] };
      }
      let rest = value;
      let out = '';
      while (rest > 0) {
        rest--;
        out = String.fromCharCode(97 + (rest % 26)) + out;
        rest = Math.floor(rest / 26);
      }
      return { text: out, issues: [] };
    }
    default:
      return null;
  }
}

export function applyGeneralFormat(text: string, format: string): FieldFormatResult {
  const kind = format.trim().toLowerCase();
  switch (kind) {
    case 'upper':
      return { text: text.toUpperCase(), issues: [] };
    case 'lower':
      return { text: text.toLowerCase(), issues: [] };
    case 'caps':
      return {
        text: text.replace(
          /\p{L}[\p{L}\p{M}'’-]*/gu,
          (word) => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase(),
        ),
        issues: [],
      };
    case 'firstcap':
      return { text: text.replace(/\p{L}/u, (ch) => ch.toUpperCase()), issues: [] };
    default:
      return (
        applyNumericGeneralFormat(text, kind) ?? {
          text,
          issues: [`unsupported-format:${kind.slice(0, 40)}`],
        }
      );
  }
}

/* ------------------------------------------------------------------ */
/* Whole-field evaluation + template rendering                         */
/* ------------------------------------------------------------------ */

const coerceRaw = (raw: unknown): string => {
  if (raw === null || raw === undefined) return '';
  if (raw instanceof Date) return Number.isNaN(raw.getTime()) ? '' : raw.toISOString();
  if (typeof raw === 'string') return raw.slice(0, MAX_RAW);
  if (typeof raw === 'number' || typeof raw === 'boolean') return String(raw);
  return '';
};

/**
 * Apply a field's switches to one recipient value. An empty value
 * stays empty and suppresses `\b`/`\f` (Word behaviour); a value the
 * picture cannot format is kept verbatim with a named issue.
 */
export function formatMergeFieldValue(
  raw: unknown,
  switches: FieldSwitch[],
  options: FieldFormatOptions = {},
): FieldFormatResult {
  const issues: string[] = [];
  for (const sw of switches) {
    if (!VALUE_SWITCHES.has(sw.name) && sw.name !== '!') {
      issues.push(`unsupported-switch:${sw.name}`);
    }
  }
  const value = coerceRaw(raw);
  if (!value.trim()) return { text: '', issues: dedupe(issues) };

  let text = value;
  const numeric = lastSwitch(switches, '#');
  const date = lastSwitch(switches, '@');
  const picture =
    numeric && date
      ? switches.lastIndexOf(numeric) > switches.lastIndexOf(date)
        ? numeric
        : date
      : (numeric ?? date);
  if (numeric && date) issues.push('conflicting-pictures');
  if (picture?.name === '#' && picture.value !== null) {
    const parsed = parseMergeNumber(value);
    if (parsed === null) issues.push(`not-a-number:${value.trim().slice(0, 40)}`);
    else text = formatNumericPicture(parsed, picture.value).text;
  } else if (picture?.name === '@' && picture.value !== null) {
    const parsed = parseMergeDate(value, options);
    if (parsed === null) issues.push(`not-a-date:${value.trim().slice(0, 40)}`);
    else text = formatDatePicture(parsed, picture.value, options);
  }

  const general = lastSwitch(switches, '*');
  if (general?.value) {
    const applied = applyGeneralFormat(text, general.value);
    text = applied.text;
    issues.push(...applied.issues);
  }

  if (text) {
    const before = lastSwitch(switches, 'b')?.value ?? '';
    const after = lastSwitch(switches, 'f')?.value ?? '';
    text = `${before}${text}${after}`;
  }
  return { text, issues: dedupe(issues) };
}

const RULE_PLACEHOLDER = /^(#if\b|else$|\/if$|SkipIf\b|Ask\b|FillIn\b|Set\b|Ref\b|Next\b)/i;

/**
 * Render every `«Field …»` / `{{Field …}}` placeholder in a template
 * through its switches. Rule placeholders (`{{#if}}`, `{{SkipIf}}`, …)
 * and `«AddressBlock»`/`«GreetingLine»` pass through untouched for
 * the rules/address engines; switches on the latter are named.
 * `{{MergeRecord}}` renders the record number, switches included.
 */
export function renderFormattedMergeFields(
  template: unknown,
  record: Record<string, string>,
  options: FieldFormatOptions = {},
): FormattedFieldsResult {
  const source = typeof template === 'string' ? template.slice(0, MAX_TEMPLATE) : '';
  const issues: string[] = [];
  const fields: string[] = [];
  const text = source.replace(/«([^»]+)»|\{\{([^}]+)\}\}/g, (whole, a?: string, b?: string) => {
    const inner = (a ?? b ?? '').trim();
    if (RULE_PLACEHOLDER.test(inner)) return whole;
    const parsed = parseMergeFieldInstruction(inner);
    issues.push(...parsed.issues);
    if (/^(AddressBlock|GreetingLine)$/i.test(parsed.field)) {
      if (parsed.switches.length > 0) {
        issues.push(`unsupported-field-switches:${parsed.field}`);
      }
      return whole;
    }
    if (parsed.field && !fields.includes(parsed.field)) fields.push(parsed.field);
    if (/^MergeRecord$/i.test(parsed.field)) {
      const rendered = formatMergeFieldValue(
        String(options.recordNumber ?? 1),
        parsed.switches,
        options,
      );
      issues.push(...rendered.issues);
      return rendered.text;
    }
    const exact = record[parsed.field];
    const foldedKey =
      exact === undefined
        ? Object.keys(record).find((key) => fold(key) === fold(parsed.field))
        : undefined;
    if (exact === undefined && foldedKey === undefined) {
      issues.push(`missing-field:${parsed.field}`);
      return '';
    }
    const rendered = formatMergeFieldValue(
      exact ?? (record[foldedKey as string] as string),
      parsed.switches,
      options,
    );
    issues.push(...rendered.issues);
    return rendered.text;
  });
  return { text, fields, issues: dedupe(issues) };
}

export function fieldFormatCatalogue() {
  return {
    switches: [
      { name: '#', meaning: 'numeric picture', example: '\\# "$#,##0.00"' },
      { name: '@', meaning: 'date-time picture', example: '\\@ "d. MMMM yyyy"' },
      { name: '*', meaning: 'general format', example: '\\* Caps' },
      { name: 'b', meaning: 'text before a non-empty result', example: '\\b "Dr. "' },
      { name: 'f', meaning: 'text after a non-empty result', example: '\\f ", PhD"' },
      { name: '!', meaning: 'lock result (accepted, no text effect)', example: '\\!' },
    ],
    generalFormats: [
      'Caps',
      'FirstCap',
      'Upper',
      'Lower',
      'Ordinal',
      'CardText',
      'DollarText',
      'Roman',
      'Alphabetic',
    ],
    statusOnly: ['charformat', 'mergeformat', 'vertical-format'],
  };
}
