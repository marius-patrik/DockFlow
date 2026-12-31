import {
  DEFAULT_FIND_OPTIONS,
  type DocumentFindMatch,
  type DocumentFindOptions,
  MAX_MATCHES,
  type NormalisedText,
} from '@dockflow/lib/document/find-replace';
import { escapeRegExp } from '@dockflow/lib/document/find-replace-escape-reg-exp';
import { plainToRegExpSource } from '@dockflow/lib/document/find-replace-plain-to-reg-exp-source';
import { stripIgnored } from '@dockflow/lib/document/find-replace-strip-ignored';
import { soundex } from '@dockflow/lib/document/soundex';
import { wildcardToRegExpSource } from '@dockflow/lib/document/wildcard-to-reg-exp-source';
import { wordForms } from '@dockflow/lib/document/word-forms';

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
