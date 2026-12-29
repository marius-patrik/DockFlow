export type ExplainEngine = 'postgres' | 'mysql' | 'sqlite';

/**
 * Build the explain statement for the Database panel's plan viewer
 * (UX checklist §20 Database, TODO row 61). Plain EXPLAIN never
 * executes the statement — no ANALYZE — so explaining a write is
 * safe and always runs read-only. Returns null for empty input,
 * input that is already an EXPLAIN, or multi-statement input
 * (a plan is per statement; the user picks one).
 */
export function explainPlanSql(sql: string, engine: ExplainEngine): string | null {
  const statement = sql.trim().replace(/;+\s*$/, '');
  if (!statement) return null;
  if (/^explain\b/i.test(statement)) return null;
  // A semicolon outside string literals means more than one statement.
  const withoutLiterals = statement
    .replace(/'(?:[^']|'')*'/g, "''")
    .replace(/"(?:[^"]|"")*"/g, '""')
    .replace(/--[^\n]*/g, ' ')
    .replace(/\/\*[\s\S]*?\*\//g, ' ');
  if (withoutLiterals.includes(';')) return null;
  if (engine === 'sqlite') return `EXPLAIN QUERY PLAN ${statement}`;
  if (engine === 'mysql') return `EXPLAIN FORMAT=JSON ${statement}`;
  return `EXPLAIN (FORMAT JSON) ${statement}`;
}
