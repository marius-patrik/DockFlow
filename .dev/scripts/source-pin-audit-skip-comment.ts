import type { StripCursor } from './source-pin-audit';

/** Skip a // or /* comment starting at the cursor. */
export function skipComment(text: string, cursor: StripCursor): void {
  if (text[cursor.i + 1] === '/') {
    while (cursor.i < text.length && text[cursor.i] !== '\n') cursor.i++;
    return;
  }
  cursor.i += 2;
  while (cursor.i < text.length && !(text[cursor.i] === '*' && text[cursor.i + 1] === '/')) {
    if (text[cursor.i] === '\n') cursor.out += '\n';
    cursor.i++;
  }
  cursor.i += 2;
}
