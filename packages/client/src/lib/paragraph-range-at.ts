export function paragraphRangeAt(text: string, caret: number): { start: number; end: number } {
  const start = text.lastIndexOf('\n', Math.max(0, caret - 1)) + 1;
  const nextBreak = text.indexOf('\n', caret);
  return { start, end: nextBreak < 0 ? text.length : nextBreak };
}
