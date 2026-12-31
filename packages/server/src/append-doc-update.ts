import { createHash } from 'node:crypto';
import { desc, eq, sql } from 'drizzle-orm';
import type { AuditOutboxTx } from './audit-outbox';
import { blobs } from './db/blob-schema';
import { docUpdates, docVersions } from './db/doc-log-schema';
import type { AppendDocUpdateInput, AppendDocUpdateResult } from './doc-log';
import { shouldCoalesceDocUpdate } from './should-coalesce-doc-update';
import { shouldRecordDocVersion } from './should-record-doc-version';

export async function appendDocUpdate(
  tx: AuditOutboxTx,
  input: AppendDocUpdateInput,
): Promise<AppendDocUpdateResult> {
  const bytes = Buffer.from(input.payload, 'utf8');
  const contentHash = createHash('sha256').update(bytes).digest('hex');
  const [latest] = await tx
    .select({ contentHash: docUpdates.contentHash, createdAt: docUpdates.createdAt })
    .from(docUpdates)
    .where(eq(docUpdates.nodeId, input.nodeId))
    .orderBy(desc(docUpdates.seq))
    .limit(1);
  if (latest?.contentHash === contentHash && !input.name?.trim()) {
    return { appended: false, versionNo: null, contentHash };
  }
  if (
    shouldCoalesceDocUpdate({
      lastAppendAt: latest?.createdAt ?? null,
      now: input.now ?? new Date(),
      name: input.name,
      coalesceMs: input.coalesceMs ?? 0,
    })
  ) {
    return { appended: false, coalesced: true, versionNo: null, contentHash };
  }
  await tx.insert(docUpdates).values({
    nodeId: input.nodeId,
    workspaceId: input.workspaceId,
    update: bytes,
    contentHash,
    actorId: input.actorId,
  });
  const [lastVersion] = await tx
    .select({ versionNo: docVersions.versionNo, createdAt: docVersions.createdAt })
    .from(docVersions)
    .where(eq(docVersions.nodeId, input.nodeId))
    .orderBy(desc(docVersions.versionNo))
    .limit(1);
  const now = input.now ?? new Date();
  if (
    !shouldRecordDocVersion({
      lastVersionAt: lastVersion?.createdAt ?? null,
      now,
      name: input.name,
    })
  ) {
    return { appended: true, versionNo: null, contentHash };
  }
  await tx
    .insert(blobs)
    .values({
      sha256: contentHash,
      sizeBytes: bytes.length,
      contentType: 'application/json',
      storageKey: `doc-versions/${contentHash.slice(0, 2)}/${contentHash}`,
    })
    .onConflictDoNothing();
  const versionNo = (lastVersion?.versionNo ?? 0) + 1;
  await tx.insert(docVersions).values({
    nodeId: input.nodeId,
    workspaceId: input.workspaceId,
    versionNo,
    name: input.name?.trim() ? input.name.trim() : null,
    blobSha: contentHash,
    createdBy: input.actorId,
    createdAt: now,
  });
  // Keep the workspace storage counter honest between reconciliations:
  // logical bytes per version (contracts §10 D9).
  await tx.execute(
    sql`update workspaces set storage_bytes = storage_bytes + ${bytes.length} where id = ${input.workspaceId}`,
  );
  return { appended: true, versionNo, contentHash };
}
