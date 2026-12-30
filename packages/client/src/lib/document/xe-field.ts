import type { IndexMark } from './references';
import { normalizeIndexMark } from './references';

/**
 * XE field round-trip (Word parity §7 Index): parse and serialise the
 * Word index-entry field instruction — the text carried by
 * `w:instrText` / `w:fldSimple/@w:instr` in a .docx package, e.g.
 * ` XE "Entry:Subentry" \b \r Bookmark \t "See also" \f "a" ` — and
 * convert between it and the editor's `indexMark` atom
 * ({ main, sub, crossReference, pageRange }, references.ts).
 *
 * Switches (Word field reference): entry text is the quoted argument,
 * levels separated by `:`; `\b` bold page number, `\i` italic page
 * number, `\r Bookmark` page range over a bookmark, `\t "text"`
 * cross-reference instead of a page number, `\f "type"` index type
 * (single letter, so several indexes can coexist), `\y "yomi"`
 * phonetic sort key. Unknown or malformed switches are named issues,
 * never silently dropped: a field that cannot round-trip exactly
 * refuses (`field: null`) instead of losing data on save.
 *
 * The editor mark is narrower than XE, so conversion names its losses
 * explicitly: levels past main/sub collapse into `sub` joined by `:`,
 * the `\r` bookmark name degrades to the boolean `pageRange`, and
 * `\b`/`\i`/`\f`/`\y` have no mark attribute. Contract:
 * .agents/notes/requirements/document-references.md.
 */

export interface XeField {
  /** Entry levels, main first; at least one, none empty. */
  levels: string[];
  /** `\b` — page number in bold. */
  boldPage: boolean;
  /** `\i` — page number in italic. */
  italicPage: boolean;
  /** `\r` — bookmark naming the page range; '' when absent. */
  rangeBookmark: string;
  /** `\t` — cross-reference text replacing the page number; '' when absent. */
  crossReference: string;
  /** `\f` — index type letter (a–z); '' when absent. */
  entryType: string;
  /** `\y` — phonetic (yomi) sort key; '' when absent. */
  yomi: string;
}

export interface XeParseResult {
  /** Null when any issue makes exact round-trip impossible. */
  field: XeField | null;
  issues: string[];
}

const MAX = 500;
const str = (value: unknown, max = MAX): string =>
  typeof value === 'string' ? value.slice(0, max) : '';

/** Junk-tolerant normaliser: trims, caps, drops empty levels/keys. */
export function normalizeXeField(value: unknown): XeField {
  const v = (value ?? {}) as Record<string, unknown>;
  const levels = (Array.isArray(v.levels) ? v.levels : [])
    .map((level) => str(level).trim())
    .filter(Boolean)
    .slice(0, 9);
  const entryType = str(v.entryType).trim().toLowerCase();
  return {
    levels,
    boldPage: v.boldPage === true,
    italicPage: v.italicPage === true,
    rangeBookmark: str(v.rangeBookmark, 255).trim(),
    crossReference: str(v.crossReference).trim(),
    entryType: /^[a-z]$/.test(entryType) ? entryType : '',
    yomi: str(v.yomi).trim(),
  };
}

const quote = (text: string): string =>
  `"${text.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`;

/**
 * Canonical serialisation: `XE "main:sub" \b \i \r Bookmark \t "xref"
 * \f "a" \y "yomi"`, switches in that fixed order, absent switches
 * omitted. Returns '' for a field with no entry level (nothing valid
 * to write). A level containing `:` cannot be represented — colon is
 * the level separator — so it is written as-is and re-parses as more
 * levels; callers needing exactness check `xeFieldIssues` first.
 */
export function serializeXeField(value: unknown): string {
  const field = normalizeXeField(value);
  if (field.levels.length === 0) return '';
  const parts = ['XE', quote(field.levels.join(':'))];
  if (field.boldPage) parts.push('\\b');
  if (field.italicPage) parts.push('\\i');
  if (field.rangeBookmark) parts.push('\\r', field.rangeBookmark);
  if (field.crossReference) parts.push('\\t', quote(field.crossReference));
  if (field.entryType) parts.push('\\f', quote(field.entryType));
  if (field.yomi) parts.push('\\y', quote(field.yomi));
  return parts.join(' ');
}

/** Named representability problems; empty means serialize→parse is exact. */
export function xeFieldIssues(value: unknown): string[] {
  const field = normalizeXeField(value);
  const issues: string[] = [];
  if (field.levels.length === 0) issues.push('missing entry text');
  for (const level of field.levels) {
    if (level.includes(':')) issues.push(`level contains ':' separator: ${level}`);
  }
  if (field.rangeBookmark && /\s/.test(field.rangeBookmark)) {
    issues.push(`range bookmark contains whitespace: ${field.rangeBookmark}`);
  }
  if (field.rangeBookmark && field.crossReference) {
    issues.push('\\r page range and \\t cross-reference cannot both apply');
  }
  return issues;
}

interface Token {
  kind: 'word' | 'quoted' | 'switch';
  text: string;
}

function tokenize(instruction: string, issues: string[]): Token[] {
  const tokens: Token[] = [];
  let i = 0;
  while (i < instruction.length) {
    const ch = instruction[i] as string;
    if (/\s/.test(ch)) {
      i += 1;
    } else if (ch === '"') {
      let text = '';
      i += 1;
      let closed = false;
      while (i < instruction.length) {
        const c = instruction[i] as string;
        if (c === '\\' && i + 1 < instruction.length) {
          text += instruction[i + 1];
          i += 2;
        } else if (c === '"') {
          closed = true;
          i += 1;
          break;
        } else {
          text += c;
          i += 1;
        }
      }
      if (!closed) issues.push('unterminated quoted string');
      tokens.push({ kind: 'quoted', text });
    } else if (ch === '\\' && /[a-zA-Z]/.test(instruction[i + 1] ?? '')) {
      tokens.push({ kind: 'switch', text: (instruction[i + 1] as string).toLowerCase() });
      i += 2;
    } else {
      let text = '';
      while (i < instruction.length && !/\s/.test(instruction[i] as string)) {
        text += instruction[i];
        i += 1;
      }
      tokens.push({ kind: 'word', text });
    }
  }
  return tokens;
}

/**
 * Parse one XE instruction (with or without surrounding whitespace /
 * field braces). Refuses by name — `field: null` plus issues — on a
 * non-XE field, missing/empty entry, unterminated quote, unknown or
 * duplicate switch, a switch missing its argument, a multi-letter
 * `\f` type, or `\r` combined with `\t`.
 */
export function parseXeField(instruction: unknown): XeParseResult {
  const issues: string[] = [];
  const raw = str(instruction, 4000).trim().replace(/^\{/, '').replace(/\}$/, '').trim();
  if (!raw) return { field: null, issues: ['empty field instruction'] };
  const tokens = tokenize(raw, issues);
  const [head, ...rest] = tokens;
  if (!head || head.kind !== 'word' || head.text.toUpperCase() !== 'XE') {
    return { field: null, issues: [`not an XE field: ${head?.text ?? ''}`] };
  }
  const field: XeField = {
    levels: [],
    boldPage: false,
    italicPage: false,
    rangeBookmark: '',
    crossReference: '',
    entryType: '',
    yomi: '',
  };
  const seen = new Set<string>();
  let i = 0;
  while (i < rest.length) {
    const token = rest[i] as Token;
    if (token.kind !== 'switch') {
      if (field.levels.length > 0) {
        issues.push(`unexpected argument: ${token.text}`);
      } else if (token.kind === 'quoted' || token.kind === 'word') {
        field.levels = token.text
          .split(':')
          .map((level) => level.trim())
          .filter(Boolean);
        if (field.levels.length === 0) issues.push('empty entry text');
      }
      i += 1;
      continue;
    }
    const sw = token.text;
    if (seen.has(sw)) issues.push(`duplicate switch \\${sw}`);
    seen.add(sw);
    const arg = rest[i + 1];
    const takeArg = (): string | null => {
      if (!arg || arg.kind === 'switch') {
        issues.push(`switch \\${sw} missing its argument`);
        return null;
      }
      i += 1;
      return arg.text;
    };
    switch (sw) {
      case 'b':
        field.boldPage = true;
        break;
      case 'i':
        field.italicPage = true;
        break;
      case 'r': {
        const bookmark = takeArg();
        if (bookmark !== null) field.rangeBookmark = bookmark.trim();
        break;
      }
      case 't': {
        const xref = takeArg();
        if (xref !== null) field.crossReference = xref.trim();
        break;
      }
      case 'f': {
        const type = takeArg();
        if (type !== null) {
          const letter = type.trim().toLowerCase();
          if (/^[a-z]$/.test(letter)) field.entryType = letter;
          else issues.push(`\\f type must be one letter a-z: ${type}`);
        }
        break;
      }
      case 'y': {
        const yomi = takeArg();
        if (yomi !== null) field.yomi = yomi.trim();
        break;
      }
      default:
        issues.push(`unknown switch \\${sw}`);
        // Consume a following argument so one bad switch is one issue.
        if (arg && arg.kind !== 'switch') i += 1;
    }
    i += 1;
  }
  if (field.levels.length === 0 && !issues.some((issue) => issue.includes('entry'))) {
    issues.push('missing entry text');
  }
  if (field.rangeBookmark && field.crossReference) {
    issues.push('\\r page range and \\t cross-reference cannot both apply');
  }
  return { field: issues.length === 0 ? normalizeXeField(field) : null, issues };
}

/** Batch parse (e.g. every instrText in a package); order preserved. */
export function parseXeFields(instructions: unknown[]): XeParseResult[] {
  return (Array.isArray(instructions) ? instructions : []).map((instruction) =>
    parseXeField(instruction),
  );
}

export interface XeMarkConversion {
  mark: IndexMark;
  /** XE data the editor mark cannot carry, named one by one. */
  losses: string[];
}

/** XE → editor `indexMark`, naming every loss instead of hiding it. */
export function xeFieldToIndexMark(value: unknown): XeMarkConversion {
  const field = normalizeXeField(value);
  const losses: string[] = [];
  if (field.levels.length > 2) {
    losses.push(`levels past subentry collapse into sub: ${field.levels.slice(2).join(':')}`);
  }
  if (field.rangeBookmark) losses.push(`\\r bookmark name lost: ${field.rangeBookmark}`);
  if (field.boldPage) losses.push('\\b bold page number has no mark attribute');
  if (field.italicPage) losses.push('\\i italic page number has no mark attribute');
  if (field.entryType) losses.push(`\\f index type lost: ${field.entryType}`);
  if (field.yomi) losses.push(`\\y yomi sort key lost: ${field.yomi}`);
  return {
    mark: normalizeIndexMark({
      main: field.levels[0] ?? '',
      sub: field.levels.slice(1).join(':'),
      crossReference: field.crossReference,
      pageRange: field.rangeBookmark !== '',
    }),
    losses,
  };
}

/**
 * Editor `indexMark` → XE. `pageRange` carries no bookmark name, so a
 * range mark needs `rangeBookmark` supplied by the caller; without it
 * the range is a named loss, never an invented bookmark.
 */
export function indexMarkToXeField(
  mark: unknown,
  options: { rangeBookmark?: string } = {},
): { field: XeField; losses: string[] } {
  const normalized = normalizeIndexMark(mark);
  const losses: string[] = [];
  const rangeBookmark = str(options.rangeBookmark, 255).trim();
  if (normalized.pageRange && !rangeBookmark) {
    losses.push('pageRange mark has no bookmark name for \\r');
  }
  if (normalized.crossReference && normalized.pageRange && rangeBookmark) {
    losses.push('\\t cross-reference dropped: \\r page range takes precedence');
  }
  const levels = [normalized.main, normalized.sub].filter(Boolean);
  return {
    field: normalizeXeField({
      levels,
      rangeBookmark: normalized.pageRange ? rangeBookmark : '',
      crossReference:
        normalized.pageRange && rangeBookmark ? '' : normalized.crossReference,
    }),
    losses,
  };
}
