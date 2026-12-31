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

export const MAX_MATCHES = 2000;

/** Word ^ codes that stand for a character class in the search box. */
export const SPECIAL_CLASSES: Record<string, string> = {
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
export const WILDCARD_SIMPLE: Record<string, string> = {
  '?': '[^\\n]',
  '*': '[^\\n]*?',
  '@': '+',
  '<': '(?<![\\p{L}\\p{N}_])',
  '>': '(?![\\p{L}\\p{N}_])',
  '(': '(',
  ')': ')',
};

export interface NormalisedText {
  text: string;
  /** Map from normalised index to original index. */
  map: number[];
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

export { expandReplacement } from '@dockflow/lib/document/expand-replacement';
export { findDocumentMatches } from '@dockflow/lib/document/find-document-matches';
export { matchSnippet } from '@dockflow/lib/document/match-snippet';
export { parseGoTo } from '@dockflow/lib/document/parse-go-to';
export { replaceDocumentMatches } from '@dockflow/lib/document/replace-document-matches';
