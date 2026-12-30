import type { StripCursor } from './source-pin-audit';

/**
 * Consume template-literal text from the cursor (just past the opening
 * backtick, or just past a substitution's closing brace). Returns true
 * when it stopped at a `${` substitution the caller must scan as code.
 */
export function consumeTemplate(text: string, cursor: StripCursor): boolean {
  while (cursor.i < text.length && text[cursor.i] !== '`') {
    if (text[cursor.i] === '\\') cursor.i += 2;
    else if (text[cursor.i] === '$' && text[cursor.i + 1] === '{') {
      cursor.i += 2;
      return true;
    } else {
      if (text[cursor.i] === '\n') cursor.out += '\n';
      cursor.i++;
    }
  }
  if (text[cursor.i] === '`') cursor.i++;
  return false;
}
