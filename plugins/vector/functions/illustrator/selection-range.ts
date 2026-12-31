import type { SelectionGranularity } from './type-system';

/** Click-count selection range (1 char, 2 word, 3 line, 4 paragraph, 5 story). */
export function selectionRange(
  text: string,
  offset: number,
  granularity: SelectionGranularity,
): { start: number; end: number } {
  const at = Math.max(0, Math.min(offset, text.length));
  if (granularity === 'story') return { start: 0, end: text.length };
  if (granularity === 'character') return { start: at, end: Math.min(text.length, at + 1) };
  if (granularity === 'paragraph' || granularity === 'line') {
    const start = text.lastIndexOf('\n', at - 1) + 1;
    const nl = text.indexOf('\n', at);
    return { start, end: nl === -1 ? text.length : nl };
  }
  const isWord = (ch: string) => /[\p{L}\p{N}'’-]/u.test(ch);
  let start = at;
  let end = at;
  while (start > 0 && isWord(text.charAt(start - 1))) start--;
  while (end < text.length && isWord(text.charAt(end))) end++;
  return start === end ? { start: at, end: Math.min(text.length, at + 1) } : { start, end };
}
