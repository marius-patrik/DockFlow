import type { TextChangeLike } from './session-documents';

/** Apply one LSP content change to a text buffer. */
export function applyTextChange(text: string, change: TextChangeLike): string {
  if (!change.range) return change.text;
  const lines = text.split('\n');
  const offset = (pos: { line: number; character: number }) =>
    lines.slice(0, pos.line).reduce((sum, line) => sum + line.length + 1, 0) + pos.character;
  const start = offset(change.range.start);
  const end = offset(change.range.end);
  return text.slice(0, start) + change.text + text.slice(end);
}
