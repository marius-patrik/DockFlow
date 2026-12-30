import { docSnapshots, docUpdates, docVersions } from '@dockflow/client/db/doc-log-schema';
import { and, desc, eq } from 'drizzle-orm';
import type { AuditOutboxTx } from '../audit-outbox';
import { appendDocUpdate } from '../doc-log';

/**
 * Restore a document version (database.md §10): restore is a new
 * version, never a rewrite. The version's payload is recovered from
 * the append-only update log (or the compaction snapshot carrying the
 * same content hash when covered updates were pruned), appended as a
 * named `Restored v<n>` version, and returned so the surface applies
 * it through its own save path — that save dedupes against the
 * restored update instead of recording a second version. A version
 * whose payload is gone fails closed with a named error.
 */
export async function restoreDocVersion(
  tx: AuditOutboxTx,
  input: { nodeId: string; workspaceId: string; actorId: string; versionNo: number },
): Promise<{ restoredFrom: number; versionNo: number; payload: string }> {
  const [version] = await tx
    .select({ blobSha: docVersions.blobSha })
    .from(docVersions)
    .where(
      and(
        eq(docVersions.nodeId, input.nodeId),
        eq(docVersions.workspaceId, input.workspaceId),
        eq(docVersions.versionNo, input.versionNo),
      ),
    )
    .limit(1);
  if (!version) throw new Error(`doc version ${input.versionNo} not found`);
  const [update] = await tx
    .select({ payload: docUpdates.update })
    .from(docUpdates)
    .where(and(eq(docUpdates.nodeId, input.nodeId), eq(docUpdates.contentHash, version.blobSha)))
    .orderBy(desc(docUpdates.seq))
    .limit(1);
  let payload = update ? Buffer.from(update.payload).toString('utf8') : null;
  if (payload === null) {
    const [snapshot] = await tx
      .select({ state: docSnapshots.state })
      .from(docSnapshots)
      .where(
        and(eq(docSnapshots.nodeId, input.nodeId), eq(docSnapshots.contentHash, version.blobSha)),
      )
      .orderBy(desc(docSnapshots.uptoSeq))
      .limit(1);
    payload = snapshot ? Buffer.from(snapshot.state).toString('utf8') : null;
  }
  if (payload === null) {
    throw new Error(
      `doc version ${input.versionNo} payload pruned: restore refused rather than guessing state`,
    );
  }
  const appended = await appendDocUpdate(tx, {
    nodeId: input.nodeId,
    workspaceId: input.workspaceId,
    actorId: input.actorId,
    payload,
    name: `Restored v${input.versionNo}`,
  });
  if (appended.versionNo === null) {
    throw new Error(`doc version ${input.versionNo} restore recorded no new version`);
  }
  return { restoredFrom: input.versionNo, versionNo: appended.versionNo, payload };
}
