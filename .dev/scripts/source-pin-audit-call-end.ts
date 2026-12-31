/** Index just past the balanced `)` closing the call whose `(` is
 * at `openAt`, string/template-aware. */
export function callEnd(text: string, openAt: number): number {
  let depth = 1;
  let i = openAt + 1;
  let quote = '';
  while (i < text.length && depth > 0) {
    const ch = text[i] ?? '';
    if (quote) {
      if (ch === '\\') i += 1;
      else if (ch === quote) quote = '';
    } else if (ch === "'" || ch === '"' || ch === '`') quote = ch;
    else if (ch === '(') depth += 1;
    else if (ch === ')') depth -= 1;
    i += 1;
  }
  return i;
}
