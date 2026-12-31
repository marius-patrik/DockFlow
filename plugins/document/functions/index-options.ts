import { foldText, type IndexEntry } from './references';

/**
 * Insert Index options (Word parity §7, Index): type (indented /
 * run-in), columns, language, sort order, format gallery, right-align
 * page numbers with a tab leader, and the INDEX field instruction
 * switches that carry those options in a document.
 *
 * Pure engine: it formats already-built index entries (see
 * `buildIndex` in references.ts) into structured lines a renderer can
 * lay out, and round-trips the option set through the INDEX field
 * switches Word writes (`\c`, `\e`, `\g`, `\h`, `\l`, `\r`, `\z`).
 * Page numbers are inputs, never invented: this editor has no
 * pagination, so callers that cannot supply page references get
 * entry lines without them rather than fabricated numbers.
 */

export const INDEX_TYPES = ['indented', 'run-in'] as const;
export type IndexType = (typeof INDEX_TYPES)[number];

export const INDEX_FORMATS = [
  'from-template',
  'classic',
  'fancy',
  'modern',
  'bulleted',
  'formal',
  'simple',
] as const;
export type IndexFormat = (typeof INDEX_FORMATS)[number];

export const INDEX_LEADERS = ['none', 'dots', 'dashes', 'line'] as const;
export type IndexLeader = (typeof INDEX_LEADERS)[number];

export const INDEX_SORTS = ['letter-by-letter', 'word-by-word'] as const;
export type IndexSort = (typeof INDEX_SORTS)[number];

/** Languages the index dialog offers; collation follows the tag. */
export const INDEX_LANGUAGES = ['en', 'cs', 'sk', 'de', 'fr', 'es', 'pl'] as const;
export type IndexLanguage = (typeof INDEX_LANGUAGES)[number];

/** Word's Insert Index dialog allows 1–4 columns. */
export const INDEX_MAX_COLUMNS = 4;

export interface IndexOptions {
  type: IndexType;
  columns: number;
  language: IndexLanguage;
  sort: IndexSort;
  format: IndexFormat;
  rightAlignPageNumbers: boolean;
  leader: IndexLeader;
  /** Separator between an entry and its first page reference (`\e`). */
  entryPageSeparator: string;
  /** Separator between page references (`\l`). */
  pageSeparator: string;
  /** Separator inside a page range (`\g`). */
  rangeSeparator: string;
  /** Letter headings (A, B, C…) between letter groups (`\h`). */
  letterHeadings: boolean;
}

export const DEFAULT_INDEX_OPTIONS: IndexOptions = {
  type: 'indented',
  columns: 2,
  language: 'en',
  sort: 'letter-by-letter',
  format: 'from-template',
  rightAlignPageNumbers: false,
  leader: 'dots',
  entryPageSeparator: ', ',
  pageSeparator: ', ',
  rangeSeparator: '–',
  letterHeadings: false,
};

const oneOf = <T extends string>(value: unknown, allowed: readonly T[], fallback: T): T =>
  allowed.includes(value as T) ? (value as T) : fallback;

const separator = (value: unknown, fallback: string): string =>
  typeof value === 'string' && value.length > 0 && value.length <= 10 ? value : fallback;

/** Lenient normalisation for stored/UI state: unknown values fall back. */
export function normalizeIndexOptions(value: unknown): IndexOptions {
  const v = (value ?? {}) as Record<string, unknown>;
  const columns =
    typeof v.columns === 'number' && Number.isFinite(v.columns)
      ? Math.min(INDEX_MAX_COLUMNS, Math.max(1, Math.round(v.columns)))
      : DEFAULT_INDEX_OPTIONS.columns;
  return {
    type: oneOf(v.type, INDEX_TYPES, DEFAULT_INDEX_OPTIONS.type),
    columns,
    language: oneOf(v.language, INDEX_LANGUAGES, DEFAULT_INDEX_OPTIONS.language),
    sort: oneOf(v.sort, INDEX_SORTS, DEFAULT_INDEX_OPTIONS.sort),
    format: oneOf(v.format, INDEX_FORMATS, DEFAULT_INDEX_OPTIONS.format),
    rightAlignPageNumbers: v.rightAlignPageNumbers === true,
    leader: oneOf(v.leader, INDEX_LEADERS, DEFAULT_INDEX_OPTIONS.leader),
    entryPageSeparator: separator(v.entryPageSeparator, DEFAULT_INDEX_OPTIONS.entryPageSeparator),
    pageSeparator: separator(v.pageSeparator, DEFAULT_INDEX_OPTIONS.pageSeparator),
    rangeSeparator: separator(v.rangeSeparator, DEFAULT_INDEX_OPTIONS.rangeSeparator),
    letterHeadings: v.letterHeadings === true,
  };
}

export type IndexOptionsResult = { ok: true; options: IndexOptions } | { ok: false; error: string };

/**
 * Strict parse for field instructions and imports: a present but
 * invalid value is a named refusal, never a silent fallback.
 */
export function parseIndexOptions(value: unknown): IndexOptionsResult {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) {
    return { ok: false, error: 'index options must be an object' };
  }
  const v = value as Record<string, unknown>;
  const check = <T extends string>(key: string, allowed: readonly T[]): string | undefined =>
    v[key] !== undefined && !allowed.includes(v[key] as T)
      ? `unsupported index ${key}: ${JSON.stringify(v[key])}`
      : undefined;
  for (const error of [
    check('type', INDEX_TYPES),
    check('language', INDEX_LANGUAGES),
    check('sort', INDEX_SORTS),
    check('format', INDEX_FORMATS),
    check('leader', INDEX_LEADERS),
  ]) {
    if (error) return { ok: false, error };
  }
  if (
    v.columns !== undefined &&
    (typeof v.columns !== 'number' ||
      !Number.isInteger(v.columns) ||
      v.columns < 1 ||
      v.columns > INDEX_MAX_COLUMNS)
  ) {
    return {
      ok: false,
      error: `index columns must be an integer 1–${INDEX_MAX_COLUMNS}: ${JSON.stringify(v.columns)}`,
    };
  }
  for (const key of ['entryPageSeparator', 'pageSeparator', 'rangeSeparator'] as const) {
    const raw = v[key];
    if (raw !== undefined && (typeof raw !== 'string' || raw.length === 0 || raw.length > 10)) {
      return { ok: false, error: `index ${key} must be a string of 1–10 characters` };
    }
  }
  return { ok: true, options: normalizeIndexOptions(v) };
}

/** The leader only renders when page numbers are right-aligned. */
export function effectiveIndexLeader(options: IndexOptions): IndexLeader {
  return options.rightAlignPageNumbers ? options.leader : 'none';
}

/* ------------------------------------------------------------------ */
/* Sorting                                                             */
/* ------------------------------------------------------------------ */

function sortKey(text: string, sort: IndexSort): string {
  const folded = foldText(text).trim();
  // Letter-by-letter ignores spaces and punctuation entirely;
  // word-by-word sorts "nothing before something", so a space ends
  // the comparison unit and sorts before any letter.
  return sort === 'letter-by-letter'
    ? folded.replace(/[^a-z0-9]/g, '')
    : folded.replace(/[^a-z0-9 ]/g, '').replace(/ +/g, ' ');
}

export function compareIndexText(
  a: string,
  b: string,
  options: Pick<IndexOptions, 'language' | 'sort'>,
): number {
  const collator = new Intl.Collator(options.language, { sensitivity: 'base' });
  const byKey = collator.compare(sortKey(a, options.sort), sortKey(b, options.sort));
  return byKey !== 0 ? byKey : collator.compare(a, b);
}

export function sortIndexEntries(entries: IndexEntry[], options: IndexOptions): IndexEntry[] {
  return [...entries]
    .map((entry) => ({
      ...entry,
      subentries: [...entry.subentries].sort((x, y) => compareIndexText(x.sub, y.sub, options)),
    }))
    .sort((x, y) => compareIndexText(x.main, y.main, options));
}

/* ------------------------------------------------------------------ */
/* Formatting                                                          */
/* ------------------------------------------------------------------ */

/** Page references supplied by a paginating renderer, keyed by entry. */
export interface IndexPageRefs {
  /** Key: folded main entry, or `main/sub` for a subentry. */
  [key: string]: Array<number | [number, number]>;
}

export const indexPageRefKey = (main: string, sub?: string): string =>
  sub ? `${foldText(main)}/${foldText(sub)}` : foldText(main);

export interface IndexLine {
  text: string;
  /** 0 = main entry / letter heading, 1 = subentry. */
  level: 0 | 1;
  kind: 'entry' | 'subentry' | 'letter-heading';
  bold: boolean;
  italic: boolean;
}

const LEADER_CHARS: Record<IndexLeader, string> = {
  none: ' ',
  dots: '.',
  dashes: '-',
  line: '_',
};

/** Join entry text and page refs, filling a leader to `width` if asked. */
export function joinIndexPageRefs(
  text: string,
  refs: Array<number | [number, number]> | undefined,
  options: IndexOptions,
  width = 48,
): string {
  if (!refs || refs.length === 0) return text;
  const pages = refs
    .map((ref) =>
      Array.isArray(ref) ? `${ref[0]}${options.rangeSeparator}${ref[1]}` : String(ref),
    )
    .join(options.pageSeparator);
  if (!options.rightAlignPageNumbers) {
    return `${text}${options.entryPageSeparator}${pages}`;
  }
  const leader = LEADER_CHARS[effectiveIndexLeader(options)];
  const fill = Math.max(1, width - text.length - pages.length);
  return `${text}${leader.repeat(fill)}${pages}`;
}

function formatMain(
  text: string,
  options: IndexOptions,
): { text: string; bold: boolean; italic: boolean } {
  switch (options.format) {
    case 'modern':
      return { text: text.toUpperCase(), bold: true, italic: false };
    case 'fancy':
      return { text, bold: true, italic: false };
    case 'formal':
      return { text, bold: false, italic: true };
    case 'bulleted':
      return { text: `• ${text}`, bold: false, italic: false };
    default:
      return { text, bold: false, italic: false };
  }
}

/**
 * Format sorted entries as structured lines. Indented type puts each
 * subentry on its own indented line; run-in type folds subentries
 * into the main entry's line after a colon. A cross-reference entry
 * renders as "Main. See Target." and carries no page references.
 */
export function formatIndexEntries(
  entries: IndexEntry[],
  options: IndexOptions,
  pageRefs: IndexPageRefs = {},
  width = 48,
): IndexLine[] {
  const lines: IndexLine[] = [];
  let currentLetter = '';
  for (const entry of sortIndexEntries(entries, options)) {
    if (options.letterHeadings) {
      const letter = (foldText(entry.main).match(/[a-z0-9]/)?.[0] ?? '#').toUpperCase();
      if (letter !== currentLetter) {
        currentLetter = letter;
        lines.push({ text: letter, level: 0, kind: 'letter-heading', bold: true, italic: false });
      }
    }
    const main = formatMain(entry.main, options);
    if (entry.crossReference) {
      lines.push({
        text: `${main.text}. See ${entry.crossReference}.`,
        level: 0,
        kind: 'entry',
        bold: main.bold,
        italic: main.italic,
      });
      continue;
    }
    if (options.type === 'run-in' && entry.subentries.length > 0) {
      const subs = entry.subentries
        .map((sub) =>
          joinIndexPageRefs(
            sub.sub,
            pageRefs[indexPageRefKey(entry.main, sub.sub)],
            { ...options, rightAlignPageNumbers: false },
            width,
          ),
        )
        .join('; ');
      const head = joinIndexPageRefs(
        main.text,
        pageRefs[indexPageRefKey(entry.main)],
        { ...options, rightAlignPageNumbers: false },
        width,
      );
      lines.push({
        text: `${head}: ${subs}`,
        level: 0,
        kind: 'entry',
        bold: main.bold,
        italic: main.italic,
      });
      continue;
    }
    lines.push({
      text: joinIndexPageRefs(main.text, pageRefs[indexPageRefKey(entry.main)], options, width),
      level: 0,
      kind: 'entry',
      bold: main.bold,
      italic: main.italic,
    });
    for (const sub of entry.subentries) {
      const prefix = options.format === 'bulleted' ? '• ' : '';
      lines.push({
        text: joinIndexPageRefs(
          `${prefix}${sub.sub}`,
          pageRefs[indexPageRefKey(entry.main, sub.sub)],
          options,
          width,
        ),
        level: 1,
        kind: 'subentry',
        bold: false,
        italic: options.format === 'formal',
      });
    }
  }
  return lines;
}

/**
 * Distribute lines into `columns` balanced columns, column-major
 * (Word fills down the first column, then the next). A letter
 * heading never ends a column alone when a following line exists.
 */
export function layoutIndexColumns(lines: IndexLine[], columns: number): IndexLine[][] {
  const count = Math.min(INDEX_MAX_COLUMNS, Math.max(1, Math.round(columns) || 1));
  if (count === 1 || lines.length === 0) return [lines];
  const perColumn = Math.ceil(lines.length / count);
  const out: IndexLine[][] = [];
  let at = 0;
  for (let column = 0; column < count && at < lines.length; column += 1) {
    let end = Math.min(lines.length, at + perColumn);
    // Keep a trailing letter heading with the entry it introduces.
    if (end < lines.length && lines[end - 1]?.kind === 'letter-heading' && end - 1 > at) {
      end -= 1;
    }
    out.push(lines.slice(at, end));
    at = end;
  }
  return out;
}

/* ------------------------------------------------------------------ */
/* INDEX field instruction round-trip                                  */
/* ------------------------------------------------------------------ */

const quoteSwitch = (value: string): string => `"${value.replace(/"/g, '\\"')}"`;

/**
 * Build the INDEX field instruction for these options. Only switches
 * that differ from Word's defaults are written, as Word itself does:
 * `\c` columns, `\e`/`\l`/`\g` separators, `\h` letter headings,
 * `\r` run-in type, `\z` language. Format-gallery and leader choices
 * live in paragraph styles, not the field, so they are not encoded.
 */
export function buildIndexFieldInstruction(options: IndexOptions): string {
  const parts = ['INDEX'];
  if (options.columns !== 1) parts.push(`\\c "${options.columns}"`);
  if (options.entryPageSeparator !== DEFAULT_INDEX_OPTIONS.entryPageSeparator) {
    parts.push(`\\e ${quoteSwitch(options.entryPageSeparator)}`);
  }
  if (options.rangeSeparator !== DEFAULT_INDEX_OPTIONS.rangeSeparator) {
    parts.push(`\\g ${quoteSwitch(options.rangeSeparator)}`);
  }
  if (options.letterHeadings) parts.push('\\h "A"');
  if (options.pageSeparator !== DEFAULT_INDEX_OPTIONS.pageSeparator) {
    parts.push(`\\l ${quoteSwitch(options.pageSeparator)}`);
  }
  if (options.type === 'run-in') parts.push('\\r');
  if (options.language !== DEFAULT_INDEX_OPTIONS.language) {
    parts.push(`\\z "${options.language}"`);
  }
  return parts.join(' ');
}

const KNOWN_SWITCHES = new Set(['c', 'e', 'g', 'h', 'l', 'r', 'z']);

/**
 * Parse an INDEX field instruction back into options. Switches this
 * engine does not model (`\b`, `\d`, `\f`, `\k`, `\p`, `\s`, `\y`)
 * are a named refusal so an import never silently drops them.
 */
export function parseIndexFieldInstruction(instruction: string): IndexOptionsResult {
  const trimmed = instruction.trim();
  if (!/^INDEX\b/i.test(trimmed)) {
    return { ok: false, error: `not an INDEX field instruction: ${JSON.stringify(instruction)}` };
  }
  const rest = trimmed.replace(/^INDEX\b/i, '');
  const raw: Record<string, unknown> = { columns: 1 };
  const switchPattern = /\\([a-zA-Z])(?:\s+"((?:\\.|[^"\\])*)")?/g;
  for (const match of rest.matchAll(switchPattern)) {
    const name = (match[1] ?? '').toLowerCase();
    const arg = match[2]?.replace(/\\"/g, '"');
    if (!KNOWN_SWITCHES.has(name)) {
      return { ok: false, error: `unsupported INDEX field switch: \\${name}` };
    }
    switch (name) {
      case 'c': {
        const columns = Number(arg);
        if (!Number.isInteger(columns)) {
          return {
            ok: false,
            error: `INDEX \\c needs an integer column count: ${JSON.stringify(arg)}`,
          };
        }
        raw.columns = columns;
        break;
      }
      case 'e':
        raw.entryPageSeparator = arg;
        break;
      case 'g':
        raw.rangeSeparator = arg;
        break;
      case 'h':
        raw.letterHeadings = true;
        break;
      case 'l':
        raw.pageSeparator = arg;
        break;
      case 'r':
        raw.type = 'run-in';
        break;
      case 'z':
        raw.language = arg?.toLowerCase();
        break;
    }
  }
  if (rest.replace(switchPattern, '').trim() !== '') {
    return {
      ok: false,
      error: `unparseable INDEX field instruction: ${JSON.stringify(instruction)}`,
    };
  }
  return parseIndexOptions(raw);
}
