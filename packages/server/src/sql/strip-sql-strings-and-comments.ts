import { skipSqlComment } from './skip-sql-comment';
import { skipSqlDollarQuoted } from './skip-sql-dollar-quoted';
import { skipSqlQuoted } from './skip-sql-quoted';

/**
 * Replace SQL string literals, quoted identifiers and comments with
 * inert placeholders, so statement splitting / keyword checks only see
 * real syntax (a `;` inside `'a;b'`, `"a;b"` or a comment is not a
 * statement separator). Handles '' escapes, E'…' backslash escapes,
 * "…"/`…`/[…] identifiers, -- / # line comments, block comments and
 * Postgres dollar-quoting ($tag$…$tag$).
 */
export function stripSqlStringsAndComments(sql: string): string {
  let out = '';
  let i = 0;
  while (i < sql.length) {
    const commentEnd = skipSqlComment(sql, i);
    if (commentEnd !== null) {
      out += ' ';
      i = commentEnd;
      continue;
    }
    const dollarEnd = skipSqlDollarQuoted(sql, i);
    if (dollarEnd !== null) {
      out += "''";
      i = dollarEnd;
      continue;
    }
    const quoted = skipSqlQuoted(sql, i);
    if (quoted) {
      out += quoted.placeholder;
      i = quoted.end;
      continue;
    }
    out += sql[i];
    i += 1;
  }
  return out;
}
