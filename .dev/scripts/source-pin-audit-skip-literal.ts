import type { StripCursor } from './source-pin-audit';
import { consumeTemplate } from './source-pin-audit-consume-template';
import { regexAllowed } from './source-pin-audit-regex-allowed';
import { skipComment } from './source-pin-audit-skip-comment';
import { skipQuoted } from './source-pin-audit-skip-quoted';
import { skipRegex } from './source-pin-audit-skip-regex';

/**
 * Skip a comment/regex/quoted literal at the cursor. Returns true
 * when a literal was skipped, false when the cursor is ordinary code.
 */
export function skipLiteral(text: string, cursor: StripCursor, substitutions: number[]): boolean {
  const ch = text[cursor.i] as string;
  const next = text[cursor.i + 1] ?? '';
  if (ch === '/' && (next === '/' || next === '*')) skipComment(text, cursor);
  else if (ch === '/' && regexAllowed(cursor.out)) skipRegex(text, cursor);
  else if (ch === "'" || ch === '"') skipQuoted(text, cursor);
  else if (ch === '`') {
    cursor.i++;
    cursor.out += "''";
    if (consumeTemplate(text, cursor)) substitutions.push(1);
  } else return false;
  return true;
}
