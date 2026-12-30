import { sql } from 'drizzle-orm';
import { WORKSPACE_BACKFILL_TABLES } from './db/workspace-backfill-sql';

/**
 * Per-workspace export + erasure core (database.md §2, PLAN row:
 * DB checklist: multi-tenancy isolation).
 *
 * One registry drives both directions so export and erasure can never
 * drift apart: every workspace-owned table from the backfill contract
 * plus the satellite tables outside that registry (plain-uuid
 * `workspace_id` with no FK yet, so a workspace delete would orphan
 * them, the participants/sharing tables born workspace-scoped
 * in migration 0052, and the node comments/tags tables of 0067).
 * `audit_events` is exported but never hard-deleted here: its
 * `workspace_id` FK set-nulls on workspace delete, so the trail
 * survives erasure without retaining tenant rows. `outbox_events`
 * payloads are tenant data and are deleted.
 *
 * Identifiers come only from this constant registry (validated
 * fail-closed before interpolation); values are always bound
 * parameters. Export redacts secret-bearing columns by name —
 * an owner export must never become a credential dump
 * (`db_connections.password_encrypted`, share/invite tokens).
 */

const WORKSPACE_SATELLITE_TABLES = [
  'file_versions',
  'media_derivatives',
  'doc_updates',
  'doc_versions',
  'conversation_participants',
  'node_shares',
  'share_links',
  'sheet_cells',
  'sheet_tabs',
  'node_comments',
  'tags',
  'documents',
  'sheets',
  'node_tags',
] as const;

/** Every table carrying this workspace's rows, export and erasure alike. */
export const WORKSPACE_DATA_TABLES: readonly string[] = [
  ...WORKSPACE_BACKFILL_TABLES.map(({ table }) => table),
  ...WORKSPACE_SATELLITE_TABLES,
];

/** Tables hard-deleted explicitly before the workspace row (no cascade FK). */
export const WORKSPACE_ERASURE_EXPLICIT_TABLES: readonly string[] = [
  ...WORKSPACE_SATELLITE_TABLES,
  'outbox_events',
];

const TABLE_NAME_RE = /^[a-z][a-z0-9_]*$/;
const SECRET_COLUMN_RE = /(password|secret|token|credential|api_key|private_key)/i;
/** Derived columns with no export value (rebuildable, bulky). */
const DERIVED_COLUMNS = new Set(['search_vector']);

export function assertWorkspaceDataTable(table: string): string {
  if (!TABLE_NAME_RE.test(table) || !WORKSPACE_DATA_TABLES.includes(table)) {
    throw new Error(`not a workspace data table: ${JSON.stringify(table)}`);
  }
  return table;
}

/** Drop secret-bearing and derived columns from one exported row. */
export function redactExportRow(row: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(row)) {
    if (SECRET_COLUMN_RE.test(key) || DERIVED_COLUMNS.has(key)) continue;
    out[key] = value;
  }
  return out;
}

export type WorkspaceErasureRefusal = 'not-owner' | 'personal-workspace' | 'slug-mismatch';

/**
 * Fail-closed erasure guard: owner role, shared workspace only
 * (personal-workspace erasure is account erasure, a separate
 * pipeline), and the caller re-typed the exact slug — the two-step
 * confirmation destructive MCP tools require.
 */
export function workspaceErasureRefusal(input: {
  role: string | null;
  kind: string;
  slug: string;
  confirmSlug: string;
}): WorkspaceErasureRefusal | null {
  if (input.role !== 'owner') return 'not-owner';
  if (input.kind === 'personal') return 'personal-workspace';
  if (input.confirmSlug !== input.slug) return 'slug-mismatch';
  return null;
}

interface SqlExecutor {
  execute: (query: ReturnType<typeof sql>) => Promise<{ rows: Record<string, unknown>[] }>;
}

export interface WorkspaceExportTable {
  rows: Record<string, unknown>[];
  truncated: boolean;
}

export interface WorkspaceExport {
  workspaceId: string;
  exportedAt: string;
  rowCapPerTable: number;
  tables: Record<string, WorkspaceExportTable>;
  /**
   * Object-store manifest: every blob this workspace references
   * (file versions, doc versions, media derivatives, registered
   * music/video), each with its fan-out `object_prefix`. The
   * synchronous export carries the manifest; the async artefact
   * additionally embeds the object bytes (`workspace-export-objects.ts`).
   */
  blobs: Record<string, unknown>[];
  /** Manifest hit the row cap: more referenced objects exist. */
  blobsTruncated: boolean;
}

/**
 * Export every tenant row of one workspace (search chunks included —
 * they are in the registry), redacted, row-capped per table with an
 * explicit truncation flag instead of a silent partial dump.
 * Authorization (owner role) is the caller's check, inside the same
 * transaction, before this runs.
 */
export async function exportWorkspaceData(
  tx: SqlExecutor,
  workspaceId: string,
  rowCapPerTable = 5000,
): Promise<WorkspaceExport> {
  const cap = Math.min(Math.max(Math.trunc(rowCapPerTable) || 5000, 1), 20000);
  const tables: Record<string, WorkspaceExportTable> = {};
  for (const table of WORKSPACE_DATA_TABLES) {
    const name = assertWorkspaceDataTable(table);
    const result = await tx.execute(
      sql`select * from ${sql.identifier(name)} where workspace_id = ${workspaceId} limit ${cap + 1}`,
    );
    tables[name] = {
      rows: result.rows.slice(0, cap).map(redactExportRow),
      truncated: result.rows.length > cap,
    };
  }
  const blobResult = await tx.execute(sql`
    select distinct b.sha256, b.size_bytes, b.content_type, b.storage_key,
      left(b.storage_key, greatest(length(b.storage_key) - 64, 0)) as object_prefix
    from blobs b
    where b.sha256 in (
      select blob_sha from file_versions where workspace_id = ${workspaceId}
      union
      select blob_sha from doc_versions where workspace_id = ${workspaceId}
      union
      select blob_sha from media_derivatives where workspace_id = ${workspaceId}
      union
      select seg->>'sha256' from media_derivatives md
        cross join lateral jsonb_array_elements(coalesce(md.metadata->'segments', '[]'::jsonb)) seg
        where md.workspace_id = ${workspaceId} and seg->>'sha256' is not null
      union
      select blob_sha from music_tracks where workspace_id = ${workspaceId}
      union
      select blob_sha from video_library_items where workspace_id = ${workspaceId}
    )
    order by b.sha256
    limit ${cap + 1}
  `);
  return {
    workspaceId,
    exportedAt: new Date().toISOString(),
    rowCapPerTable: cap,
    tables,
    blobs: blobResult.rows.slice(0, cap),
    blobsTruncated: blobResult.rows.length > cap,
  };
}

export interface WorkspaceErasure {
  workspaceId: string;
  /** Rows present per registry table immediately before deletion. */
  rowCounts: Record<string, number>;
}

/**
 * Hard-delete one workspace and every tenant row it owns. Satellite
 * and outbox rows go first (append-only tables need the audited
 * purge GUC), then the workspace row cascades members, invites and
 * every FK'd tenant table; `audit_events` set-nulls and survives as
 * the erasure trail. Blob bytes are content-addressed and may be
 * shared across tenants, so they are left for refcount GC — deleting
 * them here could erase another tenant's files. Authorization and
 * the slug confirmation are the caller's checks, same transaction.
 */
export async function eraseWorkspaceData(
  tx: SqlExecutor,
  workspaceId: string,
): Promise<WorkspaceErasure> {
  const rowCounts: Record<string, number> = {};
  for (const table of WORKSPACE_DATA_TABLES) {
    const name = assertWorkspaceDataTable(table);
    const result = await tx.execute(
      sql`select count(*)::int as n from ${sql.identifier(name)} where workspace_id = ${workspaceId}`,
    );
    rowCounts[name] = Number(result.rows[0]?.n ?? 0);
  }
  await tx.execute(sql`select set_config('app.append_only_purge', 'on', true)`);
  // Audit trail survives anonymized: nulling workspace_id here (with
  // the actor columns) keeps the FK set-null on workspace delete from
  // firing the workspace stamp trigger, which would re-attach the
  // trail to the actor's personal workspace instead of set-null.
  await tx.execute(sql`
    update audit_events set user_id = null, actor_id = null, workspace_id = null
    where workspace_id = ${workspaceId}
  `);
  for (const table of WORKSPACE_ERASURE_EXPLICIT_TABLES) {
    const name = assertWorkspaceDataTable(table);
    await tx.execute(sql`delete from ${sql.identifier(name)} where workspace_id = ${workspaceId}`);
  }
  const deleted = await tx.execute(
    sql`delete from workspaces where id = ${workspaceId} returning id`,
  );
  if (deleted.rows.length !== 1) {
    throw new Error(`workspace erasure deleted ${deleted.rows.length} workspace rows`);
  }
  return { workspaceId, rowCounts };
}
