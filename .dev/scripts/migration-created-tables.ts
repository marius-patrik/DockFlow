/** Tables a migration creates — the convergence evidence for recording. */
export function migrationCreatedTables(sql: string): string[] {
  return [...sql.matchAll(/CREATE TABLE(?: IF NOT EXISTS)? "([a-z0-9_]+)"/gi)].map(
    (match) => match[1] as string,
  );
}
