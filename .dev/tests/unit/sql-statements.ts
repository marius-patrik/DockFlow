/**
 * Parsed migration statements for unit tests (PLAN row 3): split a
 * migration on its statement-breakpoint markers (falling back to
 * semicolons), strip comment lines, and normalise whitespace, so
 * tests assert exact statement sets and statement order instead of
 * pinning source snippets with toContain/indexOf on the raw file.
 */
export function parseSqlStatements(sql: string): string[] {
  const chunks = sql.includes('--> statement-breakpoint')
    ? sql.split('--> statement-breakpoint')
    : sql.split(';');
  return chunks.map(normalizeSql).filter((statement) => statement.length > 0);
}

/** One SQL text normalised the same way statements are. */
export function normalizeSql(sql: string): string {
  return sql
    .split('\n')
    .filter((line) => !line.trim().startsWith('--'))
    .join('\n')
    .trim()
    .replace(/\s+/g, ' ')
    .replace(/;+$/, '');
}

/** Index of the first statement starting with `prefix`, or -1. */
export function statementIndex(statements: string[], prefix: string): number {
  return statements.findIndex((statement) => statement.startsWith(prefix));
}
