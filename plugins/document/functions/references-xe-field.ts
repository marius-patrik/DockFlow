/**
 * Document §7 References — XE (index entry) field round-trip engine.
 *
 * Word stores an index mark as a hidden XE field:
 *   { XE "Main entry:Subentry" \t "See also Other" \b }
 * Switches: \t cross-reference text (shown instead of a page number),
 * \r bookmark (page range over that bookmark), \f index type (one
 * character, for multiple indexes), \b bold page number, \i italic
 * page number, \y yomi (phonetic reading used for sorting).
 *
 * This engine serialises an entry to that instruction and parses an
 * instruction back, and converts between the entry and the editor's
 * `indexMark` attrs (`IndexMark` in references.ts). The editor model
 * is narrower than the field (no bookmark name, type, page-number
 * formatting or yomi), so conversions report every dropped piece by
 * name in `losses` instead of silently discarding it. Panel/export
 * wiring is separate checklist work; this is the pure engine.
 */
import { type IndexMark, normalizeIndexMark } from './references';

export interface XeFieldEntry {
  main: string;
  sub: string;
  /** \t text; empty means the index shows page numbers. */
  crossReference: string;
  /** \r bookmark name; empty means no page range. */
  pageRangeBookmark: string;
  /** \f index type, one alphanumeric character; empty = default index. */
  indexType: string;
  /** \b */
  boldPageNumber: boolean;
  /** \i */
  italicPageNumber: boolean;
  /** \y phonetic reading. */
  yomi: string;
}

export const EMPTY_XE_FIELD_ENTRY: XeFieldEntry = {
  main: '',
  sub: '',
  crossReference: '',
  pageRangeBookmark: '',
  indexType: '',
  boldPageNumber: false,
  italicPageNumber: false,
  yomi: '',
};

function capped(value: unknown, max: number): string {
  return typeof value === 'string' ? value.trim().slice(0, max) : '';
}

/** Junk-tolerant normaliser: unknown keys dropped, caps honoured. */
export function normalizeXeFieldEntry(value: unknown): XeFieldEntry {
  const v = (value ?? {}) as Record<string, unknown>;
  const type = capped(v.indexType, 8);
  return {
    main: capped(v.main, 500),
    sub: capped(v.sub, 500),
    crossReference: capped(v.crossReference, 500),
    // Bookmark names are single tokens in Word; keep the first token.
    pageRangeBookmark: capped(v.pageRangeBookmark, 200).replace(/["\\]/g, '').split(/\s+/)[0] ?? '',
    indexType: /^[a-z0-9]$/i.test(type) ? type : '',
    boldPageNumber: v.boldPageNumber === true,
    italicPageNumber: v.italicPageNumber === true,
    yomi: capped(v.yomi, 500),
  };
}

function quote(value: string): string {
  return `"${value.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`;
}

/**
 * Serialise to a field instruction (without the surrounding braces).
 * Returns '' when there is no main entry — an XE field without entry
 * text marks nothing, so it is refused rather than emitted empty.
 * A colon inside main/sub is escaped as \: so the main:sub split
 * survives the round trip.
 */
export function serializeXeField(value: unknown): string {
  const entry = normalizeXeFieldEntry(value);
  if (!entry.main) return '';
  const escapeColon = (text: string) => text.replace(/:/g, '\\:');
  const entryText = entry.sub
    ? `${escapeColon(entry.main)}:${escapeColon(entry.sub)}`
    : escapeColon(entry.main);
  const parts = ['XE', quote(entryText)];
  if (entry.crossReference) parts.push('\\t', quote(entry.crossReference));
  if (entry.pageRangeBookmark) parts.push('\\r', entry.pageRangeBookmark);
  if (entry.indexType) parts.push('\\f', quote(entry.indexType));
  if (entry.boldPageNumber) parts.push('\\b');
  if (entry.italicPageNumber) parts.push('\\i');
  if (entry.yomi) parts.push('\\y', quote(entry.yomi));
  return parts.join(' ');
}

interface Token {
  text: string;
  quoted: boolean;
}

/** Tokenise honouring quoted strings with \" and \\ escapes. */
function tokenize(text: string): Token[] {
  const tokens: Token[] = [];
  let i = 0;
  while (i < text.length) {
    while (i < text.length && /\s/.test(text[i] ?? '')) i += 1;
    if (i >= text.length) break;
    if (text[i] === '"') {
      let value = '';
      i += 1;
      while (i < text.length && text[i] !== '"') {
        if (text[i] === '\\' && (text[i + 1] === '"' || text[i + 1] === '\\')) {
          value += text[i + 1];
          i += 2;
        } else {
          value += text[i];
          i += 1;
        }
      }
      i += 1; // closing quote (or end of input)
      tokens.push({ text: value, quoted: true });
    } else {
      let j = i;
      while (j < text.length && !/\s/.test(text[j] ?? '')) j += 1;
      tokens.push({ text: text.slice(i, j), quoted: false });
      i = j;
    }
  }
  return tokens;
}

/** Split "Main:Sub" on the first unescaped colon; \: is a literal colon. */
function splitEntryText(text: string): { main: string; sub: string } {
  let main = '';
  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i] ?? '';
    if (ch === '\\' && text[i + 1] === ':') {
      main += ':';
      i += 1;
    } else if (ch === ':') {
      return { main, sub: text.slice(i + 1).replace(/\\:/g, ':') };
    } else {
      main += ch;
    }
  }
  return { main, sub: '' };
}

const VALUE_SWITCHES: Record<
  string,
  'crossReference' | 'pageRangeBookmark' | 'indexType' | 'yomi'
> = {
  t: 'crossReference',
  r: 'pageRangeBookmark',
  f: 'indexType',
  y: 'yomi',
};

/** Apply one switch token; returns how many following tokens it consumed. */
function applySwitch(entry: XeFieldEntry, key: string, next: Token | undefined): number {
  if (key === 'b') entry.boldPageNumber = true;
  else if (key === 'i') entry.italicPageNumber = true;
  const field = VALUE_SWITCHES[key];
  if (field) {
    const hasValue = next !== undefined && (next.quoted || !next.text.startsWith('\\'));
    entry[field] = hasValue ? (next?.text ?? '') : '';
    return hasValue ? 1 : 0;
  }
  // Unknown switch: drop its quoted value with it, so a field written
  // by a newer Word still yields its entry.
  return key !== 'b' && key !== 'i' && next?.quoted ? 1 : 0;
}

/**
 * Parse an XE instruction, with or without surrounding braces, switch
 * order free, entry quoted or a bare token. Returns null when the
 * instruction is not an XE field or carries no entry text.
 */
export function parseXeField(instruction: string): XeFieldEntry | null {
  if (typeof instruction !== 'string') return null;
  const raw = instruction.trim().replace(/^\{+/, '').replace(/\}+$/, '').trim();
  const tokens = tokenize(raw);
  if ((tokens[0]?.text ?? '').toUpperCase() !== 'XE') return null;
  const entry: XeFieldEntry = { ...EMPTY_XE_FIELD_ENTRY };
  let sawEntry = false;
  for (let i = 1; i < tokens.length; i += 1) {
    const token = tokens[i];
    if (!token) continue;
    if (!token.quoted && token.text.startsWith('\\') && token.text.length >= 2) {
      i += applySwitch(entry, (token.text[1] ?? '').toLowerCase(), tokens[i + 1]);
    } else if (!sawEntry) {
      const { main, sub } = splitEntryText(token.text);
      entry.main = main;
      entry.sub = sub;
      sawEntry = true;
    }
  }
  const normalized = normalizeXeFieldEntry(entry);
  return normalized.main ? normalized : null;
}

/**
 * Editor mark → XE entry. The mark's pageRange flag has no bookmark
 * name, and \r needs one, so a bare flag is reported as a loss
 * rather than serialised as a range over nothing.
 */
export function indexMarkToXeField(mark: IndexMark): {
  entry: XeFieldEntry;
  losses: string[];
} {
  const normalized = normalizeIndexMark(mark);
  const losses: string[] = [];
  if (normalized.pageRange) {
    losses.push('pageRange flag has no bookmark name for the \\r switch');
  }
  return {
    entry: {
      ...EMPTY_XE_FIELD_ENTRY,
      main: normalized.main,
      sub: normalized.sub,
      crossReference: normalized.crossReference,
    },
    losses,
  };
}

/** XE entry → editor mark, naming every field-only piece dropped. */
export function xeFieldToIndexMark(entry: XeFieldEntry): {
  mark: IndexMark;
  losses: string[];
} {
  const normalized = normalizeXeFieldEntry(entry);
  const losses: string[] = [];
  if (normalized.pageRangeBookmark) {
    losses.push(`page-range bookmark "${normalized.pageRangeBookmark}" (\\r)`);
  }
  if (normalized.indexType) losses.push(`index type "${normalized.indexType}" (\\f)`);
  if (normalized.boldPageNumber) losses.push('bold page number (\\b)');
  if (normalized.italicPageNumber) losses.push('italic page number (\\i)');
  if (normalized.yomi) losses.push(`yomi "${normalized.yomi}" (\\y)`);
  return {
    mark: {
      main: normalized.main,
      sub: normalized.sub,
      crossReference: normalized.crossReference,
      pageRange: normalized.pageRangeBookmark !== '',
    },
    losses,
  };
}
