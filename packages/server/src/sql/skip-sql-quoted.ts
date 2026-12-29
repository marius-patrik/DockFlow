/**
 * If a SQL string literal ('…', incl. E'…' backslash escapes) or quoted
 * identifier ("…", `…`, […]) starts at `index`, return the index just
 * past it and the inert placeholder to emit; otherwise null. Doubled
 * quote characters are escapes ('' / "" / `` / ]]).
 */
export function skipSqlQuoted(
  sql: string,
  index: number,
): { end: number; placeholder: string } | null {
  const ch = sql[index];
  if (ch !== "'" && ch !== '"' && ch !== '`' && ch !== '[') return null;
  const close = ch === '[' ? ']' : ch;
  const backslashEscapes =
    ch === "'" && index > 0 && (sql[index - 1] === 'E' || sql[index - 1] === 'e');
  let i = index + 1;
  while (i < sql.length) {
    if (backslashEscapes && sql[i] === '\\') {
      i += 2;
      continue;
    }
    if (sql[i] === close) {
      if (sql[i + 1] === close) {
        i += 2;
        continue;
      }
      i += 1;
      break;
    }
    i += 1;
  }
  return { end: i, placeholder: ch === "'" ? "''" : '""' };
}
