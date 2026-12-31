import type { TextRange } from './autocorrect';

export function wordRangeAt(text: string, offset: number): TextRange {
  let from = Math.min(offset, text.length);
  let to = from;
  while (from > 0 && /[\p{L}\p{N}'’-]/u.test(text[from - 1] ?? '')) from -= 1;
  while (to < text.length && /[\p{L}\p{N}'’-]/u.test(text[to] ?? '')) to += 1;
  return { from, to };
}
