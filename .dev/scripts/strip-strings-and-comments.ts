/** Blank string literals and line comments so a skip mentioned inside
 * fixture data or prose (e.g. a test-discovery preview string) is not
 * mistaken for a real skipped test. A real `test.skip('name', …)` keeps
 * its `test.skip(` code outside the string, so it still matches. */
export function stripStringsAndComments(line: string): string {
  let out = '';
  let quote: string | null = null;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (quote) {
      if (ch === '\\') i++;
      else if (ch === quote) quote = null;
      continue;
    }
    if (ch === '/' && line[i + 1] === '/') break;
    if (ch === "'" || ch === '"' || ch === '`') {
      quote = ch;
      continue;
    }
    out += ch;
  }
  return out;
}
