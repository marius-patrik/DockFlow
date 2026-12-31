/**
 * Go-to-line target parse (quick-open `:` prefix, VS Code Ctrl+G):
 * the text after the colon is `line` or `line:column`, both 1-based.
 * Empty input is the pending state right after the prefix is typed;
 * anything else malformed is refused by name instead of silently
 * falling back to file search. No clamping here — the editor owns
 * document length and clamps the valid target when it jumps.
 */
export type GoToLineParse =
  | { state: 'empty'; line: null; column: null }
  | { state: 'valid'; line: number; column: number | null }
  | { state: 'invalid'; line: null; column: null; reason: string };

function parsePart(part: string, name: string): number | string {
  if (!/^\d+$/.test(part)) return `${name} must be a whole number`;
  const value = Number(part);
  if (!Number.isSafeInteger(value)) return `${name} is too large`;
  if (value < 1) return `${name} is 1-based, so it starts at 1`;
  return value;
}

export function parseGoToLine(input: string): GoToLineParse {
  const text = input.trim();
  if (text === '') return { state: 'empty', line: null, column: null };
  const parts = text.split(':').map((part) => part.trim());
  if (parts.length > 2) {
    return { state: 'invalid', line: null, column: null, reason: 'use line or line:column' };
  }
  const line = parsePart(parts[0] ?? '', 'line');
  if (typeof line === 'string') {
    return { state: 'invalid', line: null, column: null, reason: line };
  }
  const columnText = parts[1];
  // `42:` is a line jump with the column not typed yet, not an error.
  if (columnText === undefined || columnText === '') {
    return { state: 'valid', line, column: null };
  }
  const column = parsePart(columnText, 'column');
  if (typeof column === 'string') {
    return { state: 'invalid', line: null, column: null, reason: column };
  }
  return { state: 'valid', line, column };
}
