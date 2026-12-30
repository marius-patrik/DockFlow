import {
  TENANT_FK_INVENTORY,
  type TenantFkInventoryEntry,
  UNIQUE_INVENTORY,
} from './tenant-uniques';
import { TENANT_AUDIT_CHECKS } from './tenant-uniques-audit';

/**
 * Prepared per-tenant uniques + composite tenant FK flip SQL (PLAN
 * row 9, database.md §2 boxes 2–3, issue #224), analogous to the
 * workspace_id NOT NULL flip preparation: deliberately not a
 * checked-in migration yet. The flip rides the NOT NULL flip (row 21,
 * gated on the serving host reporting zero nulls) because a unique or
 * composite FK keyed on a nullable `workspace_id` treats null rows as
 * distinct / unchecked (MATCH SIMPLE) and would silently stop
 * enforcing. When both gates pass (`db:backfill-workspaces --check`
 * READY and `db:audit-tenant-uniques` READY on the host), the flip
 * change is mechanical:
 *
 * 1. `bun run db:audit-tenant-uniques --print-sql` prints this SQL;
 *    save it as the next migration under
 *    `packages/server/src/db/migrations/` with its journal entry.
 * 2. Mirror it in the Drizzle schema in the same change: re-keyed
 *    unique indexes on `workspace_id`, `foreignKey()` composite
 *    declarations replacing the single-column references, the
 *    `UNIQUE(workspace_id, id)` indexes on parent tables, and the
 *    onConflict call sites named in `tenant-uniques.ts`.
 * 3. Land through the land queue; the serving host applies the
 *    migration on its normal update.
 *
 * Fail-closed and replay-safe: every audit check runs as an assertion
 * before any DDL (a dirty table aborts the whole flip naming the
 * check), parent uniques are `CREATE UNIQUE INDEX IF NOT EXISTS`,
 * composite FKs are added `NOT VALID` behind a `pg_constraint` guard
 * then validated before the old single-column FK drops (the invariant
 * never has a gap, and a replay after completion is a no-op), and
 * re-keyed uniques are created before the owner-scoped index drops.
 * Every candidate swaps here, including the parent-derived children
 * from the row 9 expand phase. The system-nullable child
 * (`outbox_deliveries`, ADR-0039) adds its composite FK
 * `MATCH SIMPLE ... ON UPDATE CASCADE` and retains its
 * single-column event FK permanently: MATCH SIMPLE alone would let
 * a null-workspace orphan pass, the retained FK refuses it, and
 * ON UPDATE CASCADE follows parent workspace transitions.
 * PostgreSQL 15+ is asserted: `NULLS NOT DISTINCT` (live sibling
 * names, root parent is null) and `ON DELETE SET NULL (track_id)`
 * need it; the fleet runs postgres:17.
 */

const q = (ident: string) => `"${ident}"`;
const BP = '--> statement-breakpoint';

function assertionSql(): string[] {
  return [
    `DO $$ BEGIN IF current_setting('server_version_num')::int < 150000 ` +
      `THEN RAISE EXCEPTION 'tenant uniques flip refused: PostgreSQL 15+ required'; ` +
      `END IF; END $$;${BP}`,
    ...TENANT_AUDIT_CHECKS.map(
      (check) =>
        `DO $$ BEGIN IF EXISTS (${check.sql}) ` +
        `THEN RAISE EXCEPTION 'tenant uniques flip refused: ${check.id} has violations (run db:audit-tenant-uniques)'; ` +
        `END IF; END $$;${BP}`,
    ),
  ];
}

function parentUniqueSql(): string[] {
  const parents = new Map<string, string>();
  for (const entry of TENANT_FK_INVENTORY) {
    parents.set(`${entry.parent}.${entry.parentColumn ?? 'id'}`, entry.parentColumn ?? 'id');
  }
  return [...parents.entries()].map(([key, column]) => {
    const table = key.slice(0, key.length - column.length - 1);
    return (
      `CREATE UNIQUE INDEX IF NOT EXISTS ${q(`${table}_workspace_id_${column}_idx`)} ` +
      `ON ${q(table)} ("workspace_id", ${q(column)});${BP}`
    );
  });
}

function compositeFkName(entry: TenantFkInventoryEntry): string {
  return `${entry.child}_workspace_${entry.column}_fk`;
}

function addFkSql(
  child: string,
  name: string,
  columns: string,
  references: string,
  actions: string,
): string[] {
  return [
    `DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = '${name}') THEN ` +
      `ALTER TABLE ${q(child)} ADD CONSTRAINT ${q(name)} FOREIGN KEY (${columns}) ` +
      `REFERENCES ${references} ${actions} NOT VALID; END IF; END $$;${BP}`,
    `DO $$ BEGIN IF EXISTS (SELECT 1 FROM pg_constraint WHERE conname = '${name}' AND NOT convalidated) THEN ` +
      `ALTER TABLE ${q(child)} VALIDATE CONSTRAINT ${q(name)}; END IF; END $$;${BP}`,
  ];
}

function compositeFkSql(): string[] {
  const statements: string[] = [];
  for (const entry of TENANT_FK_INVENTORY) {
    const systemNullable = entry.disposition === 'composite-ready-system-nullable';
    const actions = systemNullable
      ? 'MATCH SIMPLE ON DELETE CASCADE ON UPDATE CASCADE'
      : `ON DELETE ${entry.onDelete === 'set null' ? `SET NULL (${q(entry.column)})` : 'CASCADE'}`;
    statements.push(
      ...addFkSql(
        entry.child,
        compositeFkName(entry),
        `"workspace_id", ${q(entry.column)}`,
        `${q(entry.parent)} ("workspace_id", ${q(entry.parentColumn ?? 'id')})`,
        actions,
      ),
    );
    // ADR-0039: the system-nullable child retains its single-column
    // FK; every other candidate drops the old FK after validation.
    if (entry.currentFkName && !systemNullable) {
      statements.push(
        `ALTER TABLE ${q(entry.child)} DROP CONSTRAINT IF EXISTS ${q(entry.currentFkName)};${BP}`,
      );
    }
  }
  // file_versions / media_derivatives workspace FKs landed in
  // migration 0073; the guarded add below is a replay no-op there.
  for (const child of ['file_versions', 'media_derivatives']) {
    statements.push(
      ...addFkSql(
        child,
        `${child}_workspace_id_workspaces_id_fk`,
        '"workspace_id"',
        '"workspaces" ("id")',
        'ON DELETE CASCADE',
      ),
    );
  }
  return statements;
}

function rekeySql(): string[] {
  const statements: string[] = [];
  for (const entry of UNIQUE_INVENTORY) {
    if (entry.disposition !== 'rekey-workspace' && entry.disposition !== 'promote-to-unique') {
      continue;
    }
    const cols = (entry.newColumns ?? [])
      .map((col) => (col.includes('(') ? col : q(col)))
      .join(', ');
    const nullsNotDistinct = entry.disposition === 'promote-to-unique' ? ' NULLS NOT DISTINCT' : '';
    const where = entry.partialWhere ? ` WHERE ${entry.partialWhere}` : '';
    statements.push(
      `CREATE UNIQUE INDEX IF NOT EXISTS ${q(entry.newName ?? '')} ON ${q(entry.table)} ` +
        `(${cols})${nullsNotDistinct}${where};${BP}`,
      `DROP INDEX IF EXISTS ${q(entry.name)};${BP}`,
    );
  }
  return statements;
}

export function buildTenantUniquesSql(): string {
  return [
    '-- contract: per-tenant uniques + composite tenant FKs (row 9);',
    '-- gated on db:backfill-workspaces --check and',
    '-- db:audit-tenant-uniques both reporting READY on the host,',
    '-- applied with or after the workspace_id SET NOT NULL flip.',
    ...assertionSql(),
    ...parentUniqueSql(),
    ...compositeFkSql(),
    ...rekeySql(),
    '',
  ].join('\n');
}

export const TENANT_UNIQUES_SQL = buildTenantUniquesSql();
