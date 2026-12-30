import { sql } from 'drizzle-orm';
import { assertWorkspaceDataTable } from './assert-workspace-data-table';
import { redactExportRow } from './redact-export-row';
import {
  type SqlExecutor,
  WORKSPACE_DATA_TABLES,
  type WorkspaceExport,
  type WorkspaceExportTable,
} from './workspace-data';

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
      left(b.storage_key, length(b.storage_key) - 64) as object_prefix
    from blobs b
    where b.sha256 in (
      select blob_sha from file_versions where workspace_id = ${workspaceId}
      union
      select blob_sha from media_derivatives where workspace_id = ${workspaceId}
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
