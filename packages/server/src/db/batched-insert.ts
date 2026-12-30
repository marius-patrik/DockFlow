/**
 * Batched bulk-insert writer (database.md §19 write scaling).
 * Bulk import/restore paths insert multi-row statements in bounded
 * sequential chunks instead of one statement per row: each chunk is
 * awaited before the next starts (backpressure — at most
 * `chunkSize` rows are ever in flight), so a large import neither
 * floods the pool nor builds one unbounded statement. `COPY` stays
 * the recorded next step for import volumes that outgrow chunked
 * inserts (database-design.md write-scaling order).
 */

export const BATCHED_INSERT_CHUNK_ROWS = 500;

interface BatchedInsertDb<Table, Row> {
  insert(table: Table): { values(rows: Row[]): PromiseLike<unknown> };
}

/** Insert `rows` in bounded sequential chunks; returns rows inserted. */
export async function batchedInsert<Table, Row>(
  db: BatchedInsertDb<Table, Row>,
  table: Table,
  rows: readonly Row[],
  chunkSize: number = BATCHED_INSERT_CHUNK_ROWS,
): Promise<number> {
  if (!Number.isInteger(chunkSize) || chunkSize < 1) {
    throw new Error(`batchedInsert chunkSize must be a positive integer, got ${chunkSize}`);
  }
  for (let offset = 0; offset < rows.length; offset += chunkSize) {
    await db.insert(table).values(rows.slice(offset, offset + chunkSize));
  }
  return rows.length;
}
