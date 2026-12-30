import type { TextRange } from './autocorrect';

export function paragraphRangeAt(text: string, offset: number): TextRange {
  const from = text.lastIndexOf('\n', Math.max(0, offset - 1)) + 1;
  const end = text.indexOf('\n', offset);
  return { from, to: end === -1 ? text.length : end };
}
