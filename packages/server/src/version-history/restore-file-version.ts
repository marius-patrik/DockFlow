import { and, eq, sql } from 'drizzle-orm';
import type { AuditOutboxTx } from '../audit-outbox';
import { blobs, fileVersions } from '../db/blob-schema';
import { nodes } from '../db/nodes-schema';
import { writeAuditAndOutbox } from '../write-audit-and-outbox';

/**
 * Restore a file version (database.md §10): a new `file_versions`
 * row pointing at the restored blob, named `Restored v<n>`, charged
 * to the workspace storage counter like any version (logical bytes
 * per version), audited in the same transaction. Bytes never move —
 * the blob is content-addressed and already stored.
 */
export async function restoreFileVersion(
  tx: AuditOutboxTx,
  input: {
    nodeId: string;
    workspaceId: string;
    actorId: string;
    versionNo: number;
    requestId?: string | null | undefined;
  },
): Promise<{ restoredFrom: number; versionNo: number; blobSha: string }> {
  await tx.select({ id: nodes.id }).from(nodes).where(eq(nodes.id, input.nodeId)).for('update');
  const [version] = await tx
    .select({ blobSha: fileVersions.blobSha, sizeBytes: blobs.sizeBytes })
    .from(fileVersions)
    .innerJoin(blobs, eq(blobs.sha256, fileVersions.blobSha))
    .where(
      and(
        eq(fileVersions.nodeId, input.nodeId),
        eq(fileVersions.workspaceId, input.workspaceId),
        eq(fileVersions.versionNo, input.versionNo),
      ),
    )
    .limit(1);
  if (!version) throw new Error(`file version ${input.versionNo} not found`);
  const [latest] = await tx
    .select({ versionNo: sql<number>`coalesce(max(${fileVersions.versionNo}), 0)` })
    .from(fileVersions)
    .where(eq(fileVersions.nodeId, input.nodeId));
  const versionNo = Number(latest?.versionNo ?? 0) + 1;
  await tx.insert(fileVersions).values({
    nodeId: input.nodeId,
    workspaceId: input.workspaceId,
    versionNo,
    name: `Restored v${input.versionNo}`,
    blobSha: version.blobSha,
    createdBy: input.actorId,
  });
  await tx.execute(
    sql`update workspaces set storage_bytes = greatest(storage_bytes + ${version.sizeBytes}, 0) where id = ${input.workspaceId}`,
  );
  await writeAuditAndOutbox(tx, {
    userId: input.actorId,
    workspaceId: input.workspaceId,
    actorType: 'user',
    actorId: input.actorId,
    action: 'file.version.restored',
    entityType: 'node',
    entityId: input.nodeId,
    metadata: { restoredFrom: input.versionNo, versionNo, blobSha: version.blobSha },
    requestId: input.requestId ?? null,
    topic: 'file.version.restored',
    payload: { workspaceId: input.workspaceId, nodeId: input.nodeId, versionNo },
  });
  return { restoredFrom: input.versionNo, versionNo, blobSha: version.blobSha };
}
