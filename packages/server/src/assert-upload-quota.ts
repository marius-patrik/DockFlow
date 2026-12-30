import { sql } from 'drizzle-orm';
import { assertWithinQuota } from './assert-within-quota';
import type { Db } from './blob-upload';

export async function assertUploadQuota(
  db: Db,
  input: { workspaceId: string; addBytes: number; quotaBytes?: number | null | undefined },
): Promise<void> {
  // Quota charges the same logical sum storage reconciliation
  // maintains (§9/D9): file versions + media derivatives + doc
  // versions. Counting file versions alone let derivative/doc bytes
  // grow past the quota unchecked.
  const usageRows = await db.execute(sql`
    select
      coalesce((select sum(b.size_bytes) from file_versions fv
        join blobs b on b.sha256 = fv.blob_sha where fv.workspace_id = ${input.workspaceId}), 0)
      + coalesce((select sum(b.size_bytes) from media_derivatives md
        join blobs b on b.sha256 = md.blob_sha where md.workspace_id = ${input.workspaceId}), 0)
      + coalesce((select sum(b.size_bytes) from media_derivatives md
        cross join lateral jsonb_array_elements(coalesce(md.metadata->'segments', '[]'::jsonb)) seg
        join blobs b on b.sha256 = seg->>'sha256' where md.workspace_id = ${input.workspaceId}), 0)
      + coalesce((select sum(b.size_bytes) from doc_versions dv
        join blobs b on b.sha256 = dv.blob_sha where dv.workspace_id = ${input.workspaceId}), 0)
      as used`);
  const usage = usageRows.rows[0] as { used: string | number } | undefined;
  assertWithinQuota({
    usedBytes: Number(usage?.used ?? 0),
    addBytes: input.addBytes,
    quotaBytes: input.quotaBytes ?? null,
  });
}
