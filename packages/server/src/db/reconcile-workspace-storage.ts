import { sql } from 'drizzle-orm';
import type { requireDb } from '../require-db';

/**
 * Per-workspace storage reconciliation (database.md §9 quota):
 * `workspaces.storage_bytes` is the logical size charged per file
 * version + media derivative + doc version (contracts D9 — the same
 * definition the workspace backfill SQL in `workspace-backfill-sql.ts`
 * applies at migration/db:push time). Writers increment it on some
 * paths and not others, so the counter drifts between convergence
 * runs; db-maintenance runs this every tick so the stored counter —
 * and the observability surface reading it — converges to the
 * logical sum without a deploy. Only drifted rows are written, and
 * the corrected count is returned for the maintenance log. Quota
 * enforcement itself reads the live logical sum at upload time
 * (`blob-upload.ts`), never this counter, so a drifted counter can
 * neither grant nor refuse an upload.
 */

type Db = ReturnType<typeof requireDb>;

export const WORKSPACE_STORAGE_RECONCILE_SQL = `update workspaces w set storage_bytes = s.total
from (
  select w2.id,
    coalesce((select sum(b.size_bytes) from file_versions fv
      join blobs b on b.sha256 = fv.blob_sha where fv.workspace_id = w2.id), 0)
    + coalesce((select sum(b.size_bytes) from media_derivatives md
      join blobs b on b.sha256 = md.blob_sha where md.workspace_id = w2.id), 0)
    + coalesce((select sum(b.size_bytes) from media_derivatives md
      cross join lateral jsonb_array_elements(coalesce(md.metadata->'segments', '[]'::jsonb)) seg
      join blobs b on b.sha256 = seg->>'sha256' where md.workspace_id = w2.id), 0)
    + coalesce((select sum(b.size_bytes) from doc_versions dv
      join blobs b on b.sha256 = dv.blob_sha where dv.workspace_id = w2.id), 0)
    as total
  from workspaces w2
) s
where s.id = w.id and w.storage_bytes is distinct from s.total
returning w.id`;

export async function reconcileWorkspaceStorage(db: Db): Promise<{ corrected: number }> {
  const rows = await db.execute(sql.raw(WORKSPACE_STORAGE_RECONCILE_SQL));
  return { corrected: rows.rows.length };
}
