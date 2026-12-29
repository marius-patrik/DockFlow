/**
 * If a SQL comment starts at `index` (-- … , # … or a nested block
 * comment), return the index just past it; otherwise null.
 */
export function skipSqlComment(sql: string, index: number): number | null {
  const ch = sql[index];
  const next = sql[index + 1] ?? '';
  if ((ch === '-' && next === '-') || ch === '#') {
    let i = index;
    while (i < sql.length && sql[i] !== '\n') i += 1;
    return i;
  }
  if (ch === '/' && next === '*') {
    let depth = 1;
    let i = index + 2;
    while (i < sql.length && depth > 0) {
      if (sql[i] === '/' && sql[i + 1] === '*') {
        depth += 1;
        i += 2;
      } else if (sql[i] === '*' && sql[i + 1] === '/') {
        depth -= 1;
        i += 2;
      } else {
        i += 1;
      }
    }
    return i;
  }
  return null;
}
