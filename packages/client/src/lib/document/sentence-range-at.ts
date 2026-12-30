import type { TextRange } from './autocorrect';

export function sentenceRangeAt(text: string, offset: number): TextRange {
  let from = Math.min(offset, text.length);
  while (from > 0) {
    const before = text.slice(0, from);
    if (/[.!?…]["'”’)]?\s+$/.test(before) || before.endsWith('\n')) break;
    from -= 1;
  }
  let to = Math.min(offset, text.length);
  while (to < text.length) {
    to += 1;
    if (/[.!?…]["'”’)]?$/.test(text.slice(0, to))) break;
    if (text[to - 1] === '\n') {
      to -= 1;
      break;
    }
  }
  while (from < to && /\s/.test(text[from] ?? '')) from += 1;
  return { from, to };
}
