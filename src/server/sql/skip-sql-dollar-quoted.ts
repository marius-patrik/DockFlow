/**
 * If a Postgres dollar-quoted string ($tag$…$tag$, tag may be empty)
 * starts at `index`, return the index just past it; otherwise null.
 */
export function skipSqlDollarQuoted(sql: string, index: number): number | null {
  if (sql[index] !== '$') return null;
  const opener = /^\$[A-Za-z_][A-Za-z0-9_]*\$|^\$\$/.exec(sql.slice(index));
  if (!opener) return null;
  const tag = opener[0];
  const end = sql.indexOf(tag, index + tag.length);
  return end === -1 ? sql.length : end + tag.length;
}
