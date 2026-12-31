import type { StripCursor } from './source-pin-audit';

/** Skip a regex literal starting at the cursor, flags included. */
export function skipRegex(text: string, cursor: StripCursor): void {
  cursor.i++;
  let inClass = false;
  while (cursor.i < text.length && text[cursor.i] !== '\n') {
    const ch = text[cursor.i] as string;
    if (ch === '\\') cursor.i += 2;
    else if (ch === '[') {
      inClass = true;
      cursor.i++;
    } else if (ch === ']') {
      inClass = false;
      cursor.i++;
    } else if (ch === '/' && !inClass) {
      cursor.i++;
      break;
    } else cursor.i++;
  }
  while (cursor.i < text.length && /[a-z]/.test(text[cursor.i] as string)) cursor.i++;
  cursor.out += "''";
}
