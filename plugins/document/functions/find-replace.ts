/**
 * Word Home > Editing > Find / Replace / Go To: the pure matching
 * engine behind the editor's find bar. Text in, matches out — the
 * editor maps character offsets back to document positions, so this
 * stays unit-testable and shared by every surface that searches a
 * document. Supports Word's advanced options: match case, whole
 * words, wildcards (? * [set] [!set] {n,m} < > @), sounds-like
 * (Soundex), all word forms, match prefix/suffix, ignore punctuation
 * and white-space, and the ^ special-character codes in both the
 * search (^p paragraph, ^t tab, ^# digit, …) and the replacement
 * (^& found text, ^p, \1 wildcard groups).
 */

export interface DocumentFindOptions {
  matchCase: boolean;
  wholeWords: boolean;
  wildcards: boolean;
  soundsLike: boolean;
  allWordForms: boolean;
  matchPrefix: boolean;
  matchSuffix: boolean;
  ignorePunctuation: boolean;
  ignoreWhitespace: boolean;
}

export const DEFAULT_FIND_OPTIONS: DocumentFindOptions = {
  matchCase: false,
  wholeWords: false,
  wildcards: false,
  soundsLike: false,
  allWordForms: false,
  matchPrefix: false,
  matchSuffix: false,
  ignorePunctuation: false,
  ignoreWhitespace: false,
};

export interface DocumentFindMatch {
  start: number;
  end: number;
  text: string;
  /** Wildcard capture groups, in order (empty without wildcards). */
  groups: string[];
}

const MAX_MATCHES = 2000;

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** Word ^ codes that stand for a character class in the search box. */
const SPECIAL_CLASSES: Record<string, string> = {
  p: '\\n',
  l: '\\n',
  t: '\\t',
  '#': '\\d',
  $: '\\p{L}',
  '?': '[^\\n]',
  w: '[ \\t]',
  s: ' ',
  n: '\\n',
  m: '\\n',
  '^': '\\^',
};

/**
 * Translate a Word wildcard pattern to a RegExp source. Word syntax:
 * ? any character, * any run, [abc] / [!abc] / [a-z] sets, {n} {n,}
 * {n,m} repeat counts, @ one-or-more of the previous, < word start,
 * > word end, ( ) capture groups, \ escapes the next character.
 * ^ codes keep working inside wildcard searches too.
 */
const WILDCARD_SIMPLE: Record<string, string> = {
  '?': '[^\\n]',
  '*': '[^\\n]*?',
  '@': '+',
  '<': '(?<![\\p{L}\\p{N}_])',
  '>': '(?![\\p{L}\\p{N}_])',
  '(': '(',
  ')': ')',
};

/** [abc] / [!abc] / [a-z] set at `index`, or null when unclosed. */
function readWildcardSet(pattern: string, index: number): { source: string; end: number } | null {
  const close = pattern.indexOf(']', index + 1);
  if (close === -1) return null;
  let set = pattern.slice(index + 1, close);
  const negate = set.startsWith('!');
  if (negate) set = set.slice(1);
  return {
    source: `[${negate ? '^' : ''}${set.replace(/\\/g, '\\\\')}]`,
    end: close,
  };
}

/** {n} / {n,} / {n,m} repeat count at `index`, or null. */
function readWildcardRepeat(
  pattern: string,
  index: number,
): { source: string; end: number } | null {
  const close = pattern.indexOf('}', index + 1);
  const body = close === -1 ? '' : pattern.slice(index + 1, close);
  if (!/^\d+(,\d*)?$/.test(body)) return null;
  return { source: `{${body}}`, end: close };
}

export function wildcardToRegExpSource(pattern: string): string {
  let out = '';
  for (let i = 0; i < pattern.length; i++) {
    const ch = pattern[i] as string;
    const next = pattern[i + 1];
    const bracket =
      ch === '[' ? readWildcardSet(pattern, i) : ch === '{' ? readWildcardRepeat(pattern, i) : null;
    if (ch === '\\' && next !== undefined) {
      out += escapeRegExp(next);
      i++;
    } else if (ch === '^' && next !== undefined && SPECIAL_CLASSES[next]) {
      out += SPECIAL_CLASSES[next];
      i++;
    } else if (bracket) {
      out += bracket.source;
      i = bracket.end;
    } else {
      out += WILDCARD_SIMPLE[ch] ?? escapeRegExp(ch);
    }
  }
  return out;
}

/** Plain (non-wildcard) search text with ^ codes expanded. */
function plainToRegExpSource(query: string): string {
  let out = '';
  for (let i = 0; i < query.length; i++) {
    const ch = query[i] as string;
    const next = query[i + 1];
    if (ch === '^' && next !== undefined && SPECIAL_CLASSES[next]) {
      out += SPECIAL_CLASSES[next];
      i++;
    } else {
      out += escapeRegExp(ch);
    }
  }
  return out;
}

/**
 * English Soundex (Word "Sounds like"): first letter + three digits
 * from the consonant classes, adjacent duplicates collapsed.
 */
export function soundex(word: string): string {
  const letters = word.toUpperCase().replace(/[^A-Z]/g, '');
  if (!letters) return '';
  // A–Z consonant classes; vowels/H/W/Y carry no code.
  const codeTable = '01230120022455012623010202';
  const codeOf = (letter: string) => {
    const code = codeTable[letter.charCodeAt(0) - 65];
    return code && code !== '0' ? code : '';
  };
  let digits = '';
  let previous = codeOf(letters[0] as string);
  for (const letter of letters.slice(1)) {
    const code = codeOf(letter);
    if (code && code !== previous) digits += code;
    if (letter !== 'H' && letter !== 'W') previous = code;
    if (digits.length >= 3) break;
  }
  return `${letters[0]}${digits.padEnd(3, '0')}`.slice(0, 4);
}

/**
 * Word-form variants for "Find all word forms": the query stem with
 * the common English inflections (plural, past, -ing, comparative…)
 * plus the irregular-ish e-drop / y→i / consonant-doubling rules.
 * Deliberately a generator, not a dictionary: it over-generates
 * candidates and the document decides which ones exist.
 */
export function wordForms(word: string): string[] {
  const base = word.trim();
  if (!base) return [];
  const lower = base.toLowerCase();
  const stems = new Set<string>([lower]);
  if (lower.endsWith('e')) stems.add(lower.slice(0, -1));
  if (lower.endsWith('y')) stems.add(`${lower.slice(0, -1)}i`);
  const lastTwo = lower.slice(-2);
  if (/[^aeiou][aeiou][^aeiouwxy]$/.test(lower) && lastTwo.length === 2) {
    stems.add(lower + (lower[lower.length - 1] as string));
  }
  const suffixes = ['', 's', 'es', 'd', 'ed', 'ing', 'er', 'ers', 'est', 'ly', 'ies', 'ied'];
  const forms = new Set<string>();
  for (const stem of stems) {
    for (const suffix of suffixes) forms.add(stem + suffix);
  }
  forms.add(lower);
  return [...forms].sort((a, b) => b.length - a.length);
}

interface NormalisedText {
  text: string;
  /** Map from normalised index to original index. */
  map: number[];
}

/**
 * Strip punctuation and/or white-space for the ignore options,
 * keeping an index map so match offsets translate back to the
 * original text (a match then spans the ignored characters too).
 */
function normaliseForIgnore(text: string, options: DocumentFindOptions): NormalisedText {
  if (!options.ignorePunctuation && !options.ignoreWhitespace) {
    return { text, map: text.split('').map((_, index) => index) };
  }
  let out = '';
  const map: number[] = [];
  for (let i = 0; i < text.length; i++) {
    const ch = text[i] as string;
    if (options.ignoreWhitespace && /\s/.test(ch)) continue;
    if (options.ignorePunctuation && /[^\p{L}\p{N}\s]/u.test(ch)) continue;
    out += ch;
    map.push(i);
  }
  return { text: out, map };
}

function stripIgnored(query: string, options: DocumentFindOptions): string {
  let out = query;
  if (options.ignoreWhitespace) out = out.replace(/\s+/g, '');
  if (options.ignorePunctuation) out = out.replace(/[^\p{L}\p{N}\s]/gu, '');
  return out;
}

function buildRegExp(query: string, options: DocumentFindOptions): RegExp | null {
  const cleaned = options.wildcards ? query : stripIgnored(query, options);
  if (!cleaned) return null;
  let source: string;
  if (options.soundsLike && !options.wildcards) {
    // Sounds-like matches whole words by Soundex; handled outside the
    // regex path, this is only a fallback shape.
    source = '[\\p{L}]+';
  } else if (options.allWordForms && !options.wildcards) {
    source = `(?:${wordForms(cleaned).map(escapeRegExp).join('|')})`;
  } else if (options.wildcards) {
    source = wildcardToRegExpSource(cleaned);
  } else {
    source = plainToRegExpSource(cleaned);
  }
  const wordChar = '[\\p{L}\\p{N}_]';
  if (options.wholeWords || options.allWordForms || options.soundsLike) {
    source = `(?<!${wordChar})(?:${source})(?!${wordChar})`;
  } else {
    if (options.matchPrefix) source = `(?<!${wordChar})(?:${source})`;
    if (options.matchSuffix) source = `(?:${source})(?!${wordChar})`;
  }
  try {
    return new RegExp(source, `gu${options.matchCase ? '' : 'i'}`);
  } catch {
    // Invalid user pattern: null lets the UI show the pattern error state.
    return null;
  }
}

/**
 * Every match of `query` in `text` under the Word advanced options,
 * in document order, capped so a one-letter search on a huge
 * document cannot flood the results list.
 */
export function findDocumentMatches(
  text: string,
  query: string,
  options: DocumentFindOptions = DEFAULT_FIND_OPTIONS,
): DocumentFindMatch[] {
  if (!query || !text) return [];
  const normalised = normaliseForIgnore(text, options);
  const regex = buildRegExp(query, options);
  if (!regex) return [];
  const targetCode = options.soundsLike ? soundex(query.trim()) : null;
  const matches: DocumentFindMatch[] = [];
  for (const match of normalised.text.matchAll(regex)) {
    const start = match.index;
    const matched = match[0];
    if (!matched) continue;
    if (targetCode !== null && soundex(matched) !== targetCode) continue;
    const originalStart = normalised.map[start] ?? start;
    const originalEnd =
      (normalised.map[start + matched.length - 1] ?? start + matched.length - 1) + 1;
    matches.push({
      start: originalStart,
      end: originalEnd,
      text: text.slice(originalStart, originalEnd),
      groups: match.slice(1).map((group) => group ?? ''),
    });
    if (matches.length >= MAX_MATCHES) break;
  }
  return matches;
}

/**
 * Expand a replacement template for one match: ^& is the found
 * text, ^p/^t/^l paragraph/tab/line-break, ^^ a caret, and \1…\9
 * the wildcard capture groups (Word syntax).
 */
export function expandReplacement(template: string, match: DocumentFindMatch): string {
  let out = '';
  for (let i = 0; i < template.length; i++) {
    const ch = template[i] as string;
    const next = template[i + 1];
    if (ch === '^' && next !== undefined) {
      if (next === '&') out += match.text;
      else if (next === 'p' || next === 'l' || next === 'n' || next === 'm') out += '\n';
      else if (next === 't') out += '\t';
      else if (next === '^') out += '^';
      else out += `^${next}`;
      i++;
    } else if (ch === '\\' && next !== undefined && /[1-9]/.test(next)) {
      out += match.groups[Number(next) - 1] ?? '';
      i++;
    } else {
      out += ch;
    }
  }
  return out;
}

/** Replace every match in plain text; returns the new text + count. */
export function replaceDocumentMatches(
  text: string,
  query: string,
  replacement: string,
  options: DocumentFindOptions = DEFAULT_FIND_OPTIONS,
): { text: string; count: number } {
  const matches = findDocumentMatches(text, query, options);
  let out = '';
  let cursor = 0;
  for (const match of matches) {
    out += text.slice(cursor, match.start);
    out += expandReplacement(replacement, match);
    cursor = match.end;
  }
  out += text.slice(cursor);
  return { text: out, count: matches.length };
}

export const GO_TO_TARGETS = [
  'page',
  'section',
  'line',
  'bookmark',
  'footnote',
  'endnote',
  'field',
  'table',
  'graphic',
  'equation',
  'object',
  'heading',
  'comment',
] as const;

export type GoToTarget = (typeof GO_TO_TARGETS)[number];

export interface GoToRequest {
  target: GoToTarget;
  /** 1-based number, or a name for bookmarks; null = next of its kind. */
  value: string | null;
  /** +n / -n relative to the current position (Word Go To syntax). */
  relative: number | null;
}

/**
 * Parse a Go To entry the way Word accepts it: a bare number is a
 * page, `+3` / `-2` move relative pages, and `heading 2`,
 * `table 1`, `bookmark intro` name the target kind. A known kind
 * word alone means "next one".
 */
export function parseGoTo(input: string, fallback: GoToTarget = 'page'): GoToRequest | null {
  const trimmed = input.trim().toLowerCase();
  if (!trimmed) return null;
  const relative = /^([+-])(\d+)$/.exec(trimmed);
  if (relative) {
    const amount = Number(relative[2]) * (relative[1] === '-' ? -1 : 1);
    return { target: fallback, value: null, relative: amount };
  }
  if (/^\d+$/.test(trimmed)) {
    return { target: fallback, value: trimmed, relative: null };
  }
  const named = /^([a-z]+)\s*(.*)$/.exec(trimmed);
  if (named) {
    const kind = GO_TO_TARGETS.find((target) => target === named[1] || `${target}s` === named[1]);
    if (kind) {
      const rest = (named[2] ?? '').trim();
      const rel = /^([+-])(\d+)$/.exec(rest);
      if (rel) {
        return {
          target: kind,
          value: null,
          relative: Number(rel[2]) * (rel[1] === '-' ? -1 : 1),
        };
      }
      return { target: kind, value: rest || null, relative: null };
    }
  }
  // Anything else is a bookmark name (Word's most forgiving target).
  return { target: 'bookmark', value: input.trim(), relative: null };
}

/** Context snippet around a match for the results list. */
export function matchSnippet(
  text: string,
  match: DocumentFindMatch,
  radius = 42,
): { before: string; found: string; after: string } {
  const start = Math.max(0, match.start - radius);
  const end = Math.min(text.length, match.end + radius);
  const clean = (value: string) => value.replace(/\s+/g, ' ');
  return {
    before: `${start > 0 ? '…' : ''}${clean(text.slice(start, match.start))}`,
    found: clean(match.text),
    after: `${clean(text.slice(match.end, end))}${end < text.length ? '…' : ''}`,
  };
}
