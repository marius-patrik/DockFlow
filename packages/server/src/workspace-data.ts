import type { sql } from 'drizzle-orm';
import { WORKSPACE_BACKFILL_TABLES } from './db/workspace-backfill-sql';

const WORKSPACE_SATELLITE_TABLES = [
  'file_versions',
  'media_derivatives',
  'doc_updates',
  'doc_versions',
  'conversation_participants',
  'node_shares',
  'share_links',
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
