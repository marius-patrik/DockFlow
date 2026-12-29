import { stripSqlStringsAndComments } from './strip-sql-strings-and-comments';

/**
 * Number of SQL statements in `sql`, ignoring separators inside string
 * literals, quoted identifiers and comments. A trailing semicolon does
 * not add a statement. Used to refuse multi-statement input where a
 * transaction/role guard could be escaped with `commit; …`
 * (code review 2026-12-27, critical #3).
 */
export function countSqlStatements(sql: string): number {
  return stripSqlStringsAndComments(sql)
    .split(';')
    .filter((part) => part.trim().length > 0).length;
}
