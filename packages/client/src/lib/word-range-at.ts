import { WORD_CHAR } from '@dockflow/plugin-slide/functions/slide-editing';

// --- Word / paragraph selection --------------------------------------------

export function wordRangeAt(text: string, caret: number): { start: number; end: number } {
  let start = Math.min(caret, text.length);
  let end = start;
  while (start > 0 && WORD_CHAR.test(text[start - 1] ?? '')) start--;
  while (end < text.length && WORD_CHAR.test(text[end] ?? '')) end++;
  return { start, end };
}
