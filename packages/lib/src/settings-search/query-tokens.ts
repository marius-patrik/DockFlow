import { normalizeSearchText } from '@dockflow/lib/palette/normalize-search-text';

/**
 * Letters NFD does not decompose into base + combining mark, folded by
 * hand so e.g. "straße" and "strasse" (or "æther"/"aether") meet.
 * Czech/Slovak letters all decompose and need no entry here.
 */
export const EXTRA_FOLDS: Record<string, string> = {
  ß: 'ss',
  æ: 'ae',
  œ: 'oe',
  ø: 'o',
  ł: 'l',
  đ: 'd',
  ð: 'd',
  þ: 'th',
  ŋ: 'n',
  ħ: 'h',
  ı: 'i',
};

/** Shared normalisation for queries and haystacks; keep both sides equal. */
export function normalizeSettingSearchText(text: string): string {
  return normalizeSearchText(text).replace(/[ßæœøłđðþŋħı]/g, (ch) => EXTRA_FOLDS[ch] ?? ch);
}

/** "pinnedDockSize" -> "pinned Dock Size", "PDFZoom" -> "PDF Zoom". */
export function splitCamelCase(text: string): string {
  return text
    .replace(/([\p{Ll}\p{N}])([\p{Lu}])/gu, '$1 $2')
    .replace(/([\p{Lu}]+)([\p{Lu}][\p{Ll}])/gu, '$1 $2');
}

/**
 * Question filler (EN/CS/SK) dropped when real terms remain, so
 * "how to dark mode" / "jak na tmavý režim" narrow like "dark mode".
 * A query of only filler keeps its tokens (previous behaviour).
 */
const STOPWORDS = new Set([
  'the',
  'a',
  'an',
  'to',
  'how',
  'where',
  'jak',
  'ako',
  'kde',
  'na',
  'si',
  'se',
  'sa',
]);

/**
 * Normalised query split into tokens; multi-token queries narrow (AND).
 * Punctuation separates ("dark-mode", "font-size,", "editor.fontSize"
 * all tokenise like their spaced forms) and camelCase splits, so
 * concept queries copied from other apps or code still match.
 */
export function queryTokens(query: string): string[] {
  const tokens = [
    ...new Set(
      normalizeSettingSearchText(splitCamelCase(query))
        .split(/[^\p{L}\p{N}]+/u)
        .filter(Boolean),
    ),
  ];
  const meaningful = tokens.filter((token) => !STOPWORDS.has(token));
  if (meaningful.length > 0) return meaningful;
  if (tokens.length > 0) return tokens;
  // Punctuation-only query ("---") is not an empty query: keep it as a
  // token nothing matches instead of matching everything.
  const trimmed = query.trim();
  return trimmed ? [normalizeSettingSearchText(trimmed)] : [];
}
