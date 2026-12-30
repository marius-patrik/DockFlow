import type { StripCursor } from './source-pin-audit';
import { consumeTemplate } from './source-pin-audit-consume-template';
import { skipLiteral } from './source-pin-audit-skip-literal';

/** Source text with literals (strings, templates, regexes) and
 * comments blanked out; template substitutions stay as code. */
function stripStringsAndComments(text: string): string {
  const cursor: StripCursor = { i: 0, out: '' };
  // Brace depth inside each open template substitution.
  const substitutions: number[] = [];
  while (cursor.i < text.length) {
    const ch = text[cursor.i] as string;
    if (skipLiteral(text, cursor, substitutions)) {
      continue;
    } else if (ch === '{' && substitutions.length > 0) {
      substitutions[substitutions.length - 1] = (substitutions.at(-1) as number) + 1;
      cursor.out += ch;
      cursor.i++;
    } else if (ch === '}' && substitutions.length > 0) {
      substitutions[substitutions.length - 1] = (substitutions.at(-1) as number) - 1;
      cursor.i++;
      if (substitutions.at(-1) === 0) {
        substitutions.pop();
        if (consumeTemplate(text, cursor)) substitutions.push(1);
      } else {
        cursor.out += ch;
      }
    } else {
      cursor.out += ch;
      cursor.i++;
    }
  }
  return cursor.out;
}

/** Real absence assertions in one test file (fixtures stripped). */
export function countAbsenceAssertions(text: string): number {
  const code = stripStringsAndComments(text);
  return [...code.matchAll(/\.not\.(?:toContain|toMatch|toHaveProperty)\s*\(/g)].length;
}
