import {
  PERSONAL_WORKSPACE_ENSURE_SQL,
  WORKSPACE_BACKFILL_TABLES,
  WORKSPACE_CONTRACT_TABLES,
  WORKSPACE_PARENT_BACKFILL_TABLES,
  type WorkspaceParentBackfillTable,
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
 * blocking readiness. Parent-derived children (row 9) fill from their
 * defining parent after the owner tables and gate readiness the same
 * way: every child row derives exactly one workspace (the nullable
 * `user_active_host` parent falls back to the owner's personal
 * workspace), so zero nulls is reachable and required before the
 * composite FK flip. The system-nullable child (`outbox_deliveries`,
 * ADR-0039) gates on exempt-only nulls instead: deliveries of
 * system events stay null by design, deliveries of tenant events
 * must have been filled.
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

interface BackfillEntry {
  table: string;
  contract: boolean;
  /** Nulls matching exempt system rows do not block readiness. */
  systemNullable?: boolean;
  countSql: string;
  /** Chunked fill statements, each taking the batch size as $1. */
  updateSqls: string[];
}

function ownerEntry(table: string, ownerColumn: string): BackfillEntry {
  return {
    table,
    contract: CONTRACT_TABLE_NAMES.has(table),
    countSql:
      `select count(*)::int as nulls, ` +
      `count(*) filter (where ${ownerColumn} is null)::int as exempt ` +
      `from ${table} where workspace_id is null`,
    updateSqls: [
      `update ${table} set workspace_id = w.id from workspaces w ` +
        `where w.owner_id = ${table}.${ownerColumn} and w.kind = 'personal' ` +
        `and w.deleted_at is null and ${table}.ctid in (` +
        `select ctid from ${table} ` +
        `where workspace_id is null and ${ownerColumn} is not null limit $1)`,
    ],
  };
}

function parentEntry(entry: WorkspaceParentBackfillTable): BackfillEntry {
  const { table, parentColumn, parentTable, fallbackOwnerColumn } = entry;
  const fillable =
    `exists (select 1 from ${parentTable} p ` +
    `where p.id = ${table}.${parentColumn} and p.workspace_id is not null)` +
    (fallbackOwnerColumn ? ` or ${table}.${parentColumn} is null` : '');
  const updateSqls = [
    `update ${table} set workspace_id = p.workspace_id from ${parentTable} p ` +
      `where p.id = ${table}.${parentColumn} and p.workspace_id is not null ` +
      `and ${table}.workspace_id is null and ${table}.ctid in (` +
      `select ctid from ${table} where workspace_id is null and exists (` +
      `select 1 from ${parentTable} p2 where p2.id = ${table}.${parentColumn} ` +
      `and p2.workspace_id is not null) limit $1)`,
  ];
  if (fallbackOwnerColumn) {
    updateSqls.push(
      `update ${table} set workspace_id = w.id from workspaces w ` +
        `where w.owner_id = ${table}.${fallbackOwnerColumn} and w.kind = 'personal' ` +
        `and w.deleted_at is null and ${table}.${parentColumn} is null ` +
        `and ${table}.workspace_id is null and ${table}.ctid in (` +
        `select ctid from ${table} ` +
        `where workspace_id is null and ${parentColumn} is null limit $1)`,
    );
  }
  return {
    table,
    contract: true,
    systemNullable: entry.systemNullable ?? false,
    countSql:
      `select count(*)::int as nulls, ` +
      `count(*) filter (where not (${fillable}))::int as exempt ` +
      `from ${table} where workspace_id is null`,
    updateSqls,
  };
}

async function countNulls(
  query: BackfillQuery,
  entry: BackfillEntry,
): Promise<{ nulls: number; exemptNulls: number }> {
  const { rows } = await query(entry.countSql);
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

  const entries = [
    ...WORKSPACE_BACKFILL_TABLES.map(({ table, ownerColumn }) => ownerEntry(table, ownerColumn)),
    ...WORKSPACE_PARENT_BACKFILL_TABLES.map(parentEntry),
  ];
  const tables: WorkspaceBackfillTableReport[] = [];
  for (const entry of entries) {
    const before = await countNulls(query, entry);
    let updated = 0;
    let batches = 0;
    if (!checkOnly) {
      for (const updateSql of entry.updateSqls) {
        let statementBatches = 0;
        while (statementBatches < maxBatches) {
          const result = await query(updateSql, [batchSize]);
          const changed = result.rowCount ?? 0;
          statementBatches += 1;
          batches += 1;
          updated += changed;
          if (changed < batchSize) break;
        }
      }
    }
    const after = checkOnly ? before : await countNulls(query, entry);
    tables.push({
      table: entry.table,
      contract: entry.contract,
      nullsBefore: before.nulls,
      nullsAfter: after.nulls,
      exemptNulls: after.exemptNulls,
      updated,
      batches,
    });
  }

  return {
    checkOnly,
    ready: tables.every(
      ({ contract, nullsAfter, exemptNulls }, index) =>
        !contract ||
        nullsAfter === 0 ||
        (entries[index]?.systemNullable === true && nullsAfter === exemptNulls),
    ),
    tables,
  };
}
