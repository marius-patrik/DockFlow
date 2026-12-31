import type { StripCursor } from './source-pin-audit';

/** Skip a single/double-quoted literal starting at the cursor. */
export function skipQuoted(text: string, cursor: StripCursor): void {
  const quote = text[cursor.i] as string;
  cursor.i++;
  while (cursor.i < text.length && text[cursor.i] !== quote && text[cursor.i] !== '\n') {
    cursor.i += text[cursor.i] === '\\' ? 2 : 1;
  }
  cursor.i++;
  cursor.out += "''";
}
