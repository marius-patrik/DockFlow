import { blobs, fileVersions } from '@dockflow/client/db/blob-schema';
import { docVersions } from '@dockflow/client/db/doc-log-schema';
import { and, desc, eq, lt } from 'drizzle-orm';
import type { AuditOutboxTx } from '../audit-outbox';

/**
 * User-facing version history list (database.md §10): newest first,
 * keyset-paginated on `version_no` (never OFFSET, §22) for both
 * `doc_versions` and `file_versions`. Caller owns node authorization.
 */
export type VersionHistoryKind = 'doc' | 'file';

export async function listNodeVersions(
  tx: AuditOutboxTx,
  input: {
    kind: VersionHistoryKind;
    nodeId: string;
    workspaceId: string;
    limit: number;
    beforeVersionNo?: number | undefined;
  },
) {
  const table = input.kind === 'doc' ? docVersions : fileVersions;
  const conditions = [eq(table.nodeId, input.nodeId), eq(table.workspaceId, input.workspaceId)];
  if (input.beforeVersionNo !== undefined) {
    conditions.push(lt(table.versionNo, input.beforeVersionNo));
  }
  const rows = await tx
    .select({
      versionNo: table.versionNo,
      name: table.name,
      blobSha: table.blobSha,
      sizeBytes: blobs.sizeBytes,
      contentType: blobs.contentType,
      createdBy: table.createdBy,
      createdAt: table.createdAt,
    })
    .from(table)
    .innerJoin(blobs, eq(blobs.sha256, table.blobSha))
    .where(and(...conditions))
    .orderBy(desc(table.versionNo))
    .limit(input.limit + 1);
  const page = rows.slice(0, input.limit);
  return {
    versions: page.map((row) => ({ ...row, createdAt: row.createdAt.toISOString() })),
    nextCursor: rows.length > input.limit ? (page.at(-1)?.versionNo ?? null) : null,
  };
}
