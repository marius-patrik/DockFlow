import {
  PERSONAL_WORKSPACE_ENSURE_SQL,
  WORKSPACE_BACKFILL_TABLES,
  WORKSPACE_CONTRACT_TABLES,
} from './workspace-backfill-sql';

/**
 * Repeatable workspace_id backfill job (DB slice 5, PLAN row 21,
 * issue #322). The migration/`db:push` convergence SQL fills nulls in
 * one statement per table; this job is the operator-runnable form for
 * a live host: it creates any missing personal workspaces, then fills
 * null `workspace_id` in bounded ctid batches (short row locks, no
 * long table-wide update), and reports per-table null counts before
 * and after. `ready` is the NOT NULL readiness signal: every contract
 * table at zero nulls. Audit/outbox rows with a null owner are system
 * rows and stay null by design — counted as `exemptNulls`, never
 * blocking readiness.
 *
 * Run it via `bun run db:backfill-workspaces` (`--check` counts only,
 * writes nothing). Idempotent: a second run updates zero rows.
 */

export interface BackfillQueryResult {
  rows: Array<Record<string, unknown>>;
  rowCount?: number | null;
}

export type BackfillQuery = (text: string, params?: unknown[]) => Promise<BackfillQueryResult>;

export interface WorkspaceBackfillTableReport {
  table: string;
  contract: boolean;
  nullsBefore: number;
  nullsAfter: number;
  /** Null-owner system rows (audit/outbox) that stay null by design. */
  exemptNulls: number;
  updated: number;
  batches: number;
}

export interface WorkspaceBackfillReport {
  checkOnly: boolean;
  ready: boolean;
  tables: WorkspaceBackfillTableReport[];
}

const CONTRACT_TABLE_NAMES = new Set(WORKSPACE_CONTRACT_TABLES.map(({ table }) => table));

async function countNulls(
  query: BackfillQuery,
  table: string,
  ownerColumn: string,
): Promise<{ nulls: number; exemptNulls: number }> {
  const { rows } = await query(
    `select count(*)::int as nulls, ` +
      `count(*) filter (where ${ownerColumn} is null)::int as exempt ` +
      `from ${table} where workspace_id is null`,
  );
  return {
    nulls: Number(rows[0]?.nulls ?? 0),
    exemptNulls: Number(rows[0]?.exempt ?? 0),
  };
}

export async function runWorkspaceBackfill(
  query: BackfillQuery,
  options: { batchSize?: number; checkOnly?: boolean; maxBatchesPerTable?: number } = {},
): Promise<WorkspaceBackfillReport> {
  const batchSize = options.batchSize ?? 5000;
  const checkOnly = options.checkOnly ?? false;
  const maxBatches = options.maxBatchesPerTable ?? 10000;
  if (!checkOnly) await query(PERSONAL_WORKSPACE_ENSURE_SQL);

  const tables: WorkspaceBackfillTableReport[] = [];
  for (const { table, ownerColumn } of WORKSPACE_BACKFILL_TABLES) {
    const before = await countNulls(query, table, ownerColumn);
    let updated = 0;
    let batches = 0;
    if (!checkOnly) {
      while (batches < maxBatches) {
        const result = await query(
          `update ${table} set workspace_id = w.id from workspaces w ` +
            `where w.owner_id = ${table}.${ownerColumn} and w.kind = 'personal' ` +
            `and w.deleted_at is null and ${table}.ctid in (` +
            `select ctid from ${table} ` +
            `where workspace_id is null and ${ownerColumn} is not null limit $1)`,
          [batchSize],
        );
        const changed = result.rowCount ?? 0;
        batches += 1;
        updated += changed;
        if (changed < batchSize) break;
      }
    }
    const after = checkOnly ? before : await countNulls(query, table, ownerColumn);
    tables.push({
      table,
      contract: CONTRACT_TABLE_NAMES.has(table),
      nullsBefore: before.nulls,
      nullsAfter: after.nulls,
      exemptNulls: after.exemptNulls,
      updated,
      batches,
    });
  }

  return {
    checkOnly,
    ready: tables.every(({ contract, nullsAfter }) => !contract || nullsAfter === 0),
    tables,
  };
}
