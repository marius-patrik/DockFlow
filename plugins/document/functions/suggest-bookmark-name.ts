import { BOOKMARK_NAME_MAX } from './links';

/** Suggest a valid bookmark name from selected text. */
export function suggestBookmarkName(text: string): string {
  const cleaned = text
    .trim()
    .replace(/\s+/g, '_')
    .replace(/[^\p{L}\p{N}_]/gu, '')
    .slice(0, BOOKMARK_NAME_MAX);
  if (!cleaned) return '';
  return /^[\p{L}_]/u.test(cleaned) ? cleaned : `_${cleaned}`.slice(0, BOOKMARK_NAME_MAX);
}
