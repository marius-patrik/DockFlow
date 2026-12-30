import type { sql } from 'drizzle-orm';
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

export const TABLE_NAME_RE = /^[a-z][a-z0-9_]*$/;

export const SECRET_COLUMN_RE = /(password|secret|token|credential|api_key|private_key)/i;

/** Derived columns with no export value (rebuildable, bulky). */
export const DERIVED_COLUMNS = new Set(['search_vector']);

export type WorkspaceErasureRefusal = 'not-owner' | 'personal-workspace' | 'slug-mismatch';

export interface SqlExecutor {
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

export interface WorkspaceErasure {
  workspaceId: string;
  /** Rows present per registry table immediately before deletion. */
  rowCounts: Record<string, number>;
}
