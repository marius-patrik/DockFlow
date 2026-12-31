import { TENANT_FK_INVENTORY, TENANT_FLIP_TABLES, UNIQUE_INVENTORY } from './tenant-uniques';

/**
 * Dedupe / cross-tenant audit for the per-tenant uniques + composite
 * FK flip (PLAN row 9, database.md §2 boxes 2–3). Read-only: reports
 * every row group that would break re-keying a unique on
 * `workspace_id`, every child row whose workspace disagrees with its
 * parent (composite FK would refuse it), every orphan plain reference
 * (missing FK would refuse it), null `workspace_id` on flip tables,
 * and join rows whose two parents sit in different workspaces.
 * Child rows are named by `ctid`: the parent-derived join/state
 * children have no `id` column. `ready` is the flip gate:
 * zero violations across all checks.
 *
 * Run it via `bun run db:audit-tenant-uniques` (`--print-sql` prints
 * the prepared flip SQL instead). The same check SQL is embedded as
 * fail-closed assertions at the head of the flip SQL
 * (`tenant-uniques-sql.ts`), so audit and migration cannot drift.
 */

export type TenantAuditCheckKind =
  'null-workspace' | 'unique-collision' | 'cross-tenant' | 'orphan-reference' | 'parent-mismatch';

export interface TenantAuditCheck {
  id: string;
  kind: TenantAuditCheckKind;
  table: string;
  /** Violation rows: `detail` text + `violations` count per row. */
  sql: string;
}

export interface TenantAuditCheckResult extends TenantAuditCheck {
  totalViolations: number;
  groups: number;
  samples: Array<{ detail: string; violations: number }>;
}

export interface TenantUniquesAuditReport {
  ready: boolean;
  totalViolations: number;
  checks: TenantAuditCheckResult[];
}

export type TenantAuditQuery = (
  text: string,
  params?: unknown[],
) => Promise<{ rows: Array<Record<string, unknown>>; rowCount?: number | null }>;

const q = (ident: string) => `"${ident}"`;

function collisionCheck(entry: (typeof UNIQUE_INVENTORY)[number]): TenantAuditCheck {
  const cols = entry.newColumns ?? [];
  const keyText = cols.map((col) => `coalesce((${col})::text, '<null>')`).join(` || '|' || `);
  const where = entry.partialWhere ? ` where ${entry.partialWhere}` : '';
  return {
    id: `collision:${entry.newName}`,
    kind: 'unique-collision',
    table: entry.table,
    sql:
      `select (${keyText}) as detail, (count(*) - 1)::int as violations ` +
      `from ${q(entry.table)}${where} group by ${cols.join(', ')} having count(*) > 1`,
  };
}

function crossTenantCheck(entry: (typeof TENANT_FK_INVENTORY)[number]): TenantAuditCheck {
  return {
    id: `cross-tenant:${entry.child}.${entry.column}`,
    kind: 'cross-tenant',
    table: entry.child,
    sql:
      `select (c.ctid)::text as detail, 1 as violations ` +
      `from ${q(entry.child)} c join ${q(entry.parent)} p ` +
      `on p.${q(entry.parentColumn ?? 'id')} = c.${q(entry.column)} ` +
      `where c.${q(entry.column)} is not null ` +
      `and c."workspace_id" is distinct from p."workspace_id"`,
  };
}

function orphanCheck(entry: (typeof TENANT_FK_INVENTORY)[number]): TenantAuditCheck {
  return {
    id: `orphan:${entry.child}.${entry.column}`,
    kind: 'orphan-reference',
    table: entry.child,
    sql:
      `select (c.ctid)::text as detail, 1 as violations ` +
      `from ${q(entry.child)} c left join ${q(entry.parent)} p ` +
      `on p.${q(entry.parentColumn ?? 'id')} = c.${q(entry.column)} ` +
      `where c.${q(entry.column)} is not null and p.${q(entry.parentColumn ?? 'id')} is null`,
  };
}

/** Join rows whose two parents already disagree on workspace. */
const PARENT_MISMATCH_CHECKS: TenantAuditCheck[] = [
  {
    id: 'parent-mismatch:music_playlist_items',
    kind: 'parent-mismatch',
    table: 'music_playlist_items',
    sql:
      `select (i."playlist_id" || ':' || i."track_id") as detail, 1 as violations ` +
      `from "music_playlist_items" i ` +
      `join "music_playlists" p on p."id" = i."playlist_id" ` +
      `join "music_tracks" t on t."id" = i."track_id" ` +
      `where p."workspace_id" is distinct from t."workspace_id"`,
  },
  {
    id: 'parent-mismatch:video_playlist_items',
    kind: 'parent-mismatch',
    table: 'video_playlist_items',
    sql:
      `select (i."playlist_id" || ':' || i."item_id") as detail, 1 as violations ` +
      `from "video_playlist_items" i ` +
      `join "video_playlists" p on p."id" = i."playlist_id" ` +
      `join "video_library_items" t on t."id" = i."item_id" ` +
      `where p."workspace_id" is distinct from t."workspace_id"`,
  },
];

export const TENANT_AUDIT_CHECKS: TenantAuditCheck[] = [
  ...TENANT_FLIP_TABLES.map(
    (table): TenantAuditCheck => ({
      id: `null-workspace:${table}`,
      kind: 'null-workspace',
      table,
      sql:
        `select 'null workspace_id rows' as detail, count(*)::int as violations ` +
        `from ${q(table)} where "workspace_id" is null having count(*) > 0`,
    }),
  ),
  ...UNIQUE_INVENTORY.filter(
    (entry) => entry.disposition === 'rekey-workspace' || entry.disposition === 'promote-to-unique',
  ).map(collisionCheck),
  // Every candidate, including system-nullable outbox_deliveries:
  // `is distinct from` passes system null=null and flags both
  // tenant-event/null-delivery and system-event/workspace-delivery.
  ...TENANT_FK_INVENTORY.map(crossTenantCheck),
  ...TENANT_FK_INVENTORY.filter((entry) => entry.disposition === 'missing-fk').map(orphanCheck),
  ...PARENT_MISMATCH_CHECKS,
];

const SAMPLE_LIMIT = 20;

export async function runTenantUniquesAudit(
  query: TenantAuditQuery,
): Promise<TenantUniquesAuditReport> {
  const checks: TenantAuditCheckResult[] = [];
  for (const check of TENANT_AUDIT_CHECKS) {
    const { rows } = await query(
      `with v as (${check.sql}) ` +
        `select detail, violations, ` +
        `(select coalesce(sum(violations), 0)::int from v) as total, ` +
        `(select count(*)::int from v) as groups from v limit ${SAMPLE_LIMIT}`,
    );
    checks.push({
      ...check,
      totalViolations: Number(rows[0]?.total ?? 0),
      groups: Number(rows[0]?.groups ?? 0),
      samples: rows.map((row) => ({
        detail: String(row.detail),
        violations: Number(row.violations),
      })),
    });
  }
  const totalViolations = checks.reduce((sum, check) => sum + check.totalViolations, 0);
  return { ready: totalViolations === 0, totalViolations, checks };
}
