import { type SQL, sql } from 'drizzle-orm';

/**
 * Unlogged-staging bulk import writer (database.md §19 write
 * scaling). Large imports land in a session temp table first —
 * temp tables are unlogged, so staging writes skip WAL — then one
 * `INSERT … SELECT` moves the staged rows into the target, instead
 * of many multi-row statements against the logged target. Below
 * the caller-configured threshold the direct chunked insert is
 * cheaper and the staging path is skipped entirely.
 *
 * Rows travel as one jsonb payload per row, bound as parameters;
 * `jsonb_populate_recordset` casts each payload onto the target
 * row type, so text/jsonb/numeric columns all resolve by column
 * name. Identifiers are validated fail-closed before they reach
 * SQL text — a staging writer never interpolates unchecked names.
 */

export const STAGED_BULK_INSERT_DEFAULT_THRESHOLD = 1000;

const IDENTIFIER = /^[a-z_][a-z0-9_]*$/;

export interface StagedBulkInsertOptions {
  /** Target table name (plain identifier, validated). */
  table: string;
  /** Target column names, in payload-key order (validated). */
  columns: readonly string[];
  /** Rows keyed by target column name. */
  rows: readonly Record<string, unknown>[];
  /** Stage at or above this many rows; below it, insert directly. */
  threshold?: number;
  /** Payload rows per staging statement (backpressure bound). */
  chunkSize?: number;
}

interface StagedBulkInsertDb {
  execute(query: SQL): PromiseLike<unknown>;
  insert(table: never): { values(rows: never[]): PromiseLike<unknown> };
  /**
   * Present on the pooled database handle (and on a transaction, as a
   * savepoint). Staging runs inside it: a temp table is session-scoped,
   * so bare pooled `execute` calls can land on different connections
   * and the staging table would not exist for the next statement.
   */
  transaction?: <T>(run: (tx: StagedBulkInsertDb) => Promise<T>) => Promise<T>;
}

function assertIdentifier(kind: string, value: string): void {
  if (!IDENTIFIER.test(value)) {
    throw new Error(`stagedBulkInsert ${kind} must be a plain identifier, got ${value}`);
  }
}

function positiveInt(kind: string, value: number): number {
  if (!Number.isInteger(value) || value < 1) {
    throw new Error(`stagedBulkInsert ${kind} must be a positive integer, got ${value}`);
  }
  return value;
}

/** Pure routing decision, unit-tested without a database. */
export function shouldStageBulkInsert(rowCount: number, threshold: number): boolean {
  return rowCount >= positiveInt('threshold', threshold);
}

/**
 * Insert `rows` into `table`, staging through an unlogged temp
 * table at/above the threshold. `directInsert` is the caller's
 * typed chunked insert for the below-threshold path. Returns the
 * row count inserted. The staging table is dropped on every path,
 * including failure, so a pooled session never leaks it.
 */
export async function stagedBulkInsert(
  db: StagedBulkInsertDb,
  options: StagedBulkInsertOptions,
  directInsert: () => Promise<number>,
): Promise<number> {
  const { table, columns, rows } = options;
  assertIdentifier('table', table);
  if (columns.length === 0) throw new Error('stagedBulkInsert columns must not be empty');
  for (const column of columns) assertIdentifier('column', column);
  const threshold = options.threshold ?? STAGED_BULK_INSERT_DEFAULT_THRESHOLD;
  const chunkSize = positiveInt('chunkSize', options.chunkSize ?? 500);
  if (!shouldStageBulkInsert(rows.length, threshold)) return directInsert();

  const stage = `dockflow_stage_${table}`;
  const columnList = columns.map((column) => `"${column}"`).join(', ');
  const runStaged = async (session: StagedBulkInsertDb): Promise<number> => {
    await session.execute(sql.raw(`drop table if exists pg_temp."${stage}"`));
    await session.execute(
      sql.raw(`create temp table "${stage}" (payload jsonb not null) on commit drop`),
    );
    try {
      for (let offset = 0; offset < rows.length; offset += chunkSize) {
        const chunk = rows.slice(offset, offset + chunkSize);
        const values = sql.join(
          chunk.map((row) => sql`(${JSON.stringify(row)}::jsonb)`),
          sql`, `,
        );
        await session.execute(
          sql`insert into ${sql.raw(`pg_temp."${stage}"`)} (payload) values ${values}`,
        );
      }
      await session.execute(
        sql.raw(
          `insert into "${table}" (${columnList}) ` +
            `select ${columnList} from jsonb_populate_recordset(null::"${table}", ` +
            `(select coalesce(jsonb_agg(payload), '[]'::jsonb) from pg_temp."${stage}"))`,
        ),
      );
    } finally {
      await session.execute(sql.raw(`drop table if exists pg_temp."${stage}"`));
    }
    return rows.length;
  };
  // One session for create -> stage -> land -> drop (see the
  // transaction note on StagedBulkInsertDb); a handle without a
  // transaction method is already a single session.
  return db.transaction ? db.transaction(runStaged) : runStaged(db);
}
