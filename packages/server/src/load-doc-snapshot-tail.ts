import { docUpdates } from '@dockflow/client/db/doc-log-schema';
import { and, asc, eq, gt } from 'drizzle-orm';
import type { AuditOutboxTx } from './audit-outbox';
import { latestDocSnapshot } from './doc-snapshot-latest-doc-snapshot';

/** Snapshot + tail read shape for the API: state at uptoSeq, then updates. */
export async function loadDocSnapshotTail(
  tx: AuditOutboxTx,
  input: { nodeId: string; tailLimit: number },
) {
  const snapshot = await latestDocSnapshot(tx, input.nodeId);
  const afterSeq = snapshot?.uptoSeq ?? 0;
  const tail = await tx
    .select({
      seq: docUpdates.seq,
      payload: docUpdates.update,
      contentHash: docUpdates.contentHash,
      actorId: docUpdates.actorId,
      createdAt: docUpdates.createdAt,
    })
    .from(docUpdates)
    .where(and(eq(docUpdates.nodeId, input.nodeId), gt(docUpdates.seq, afterSeq)))
    .orderBy(asc(docUpdates.seq))
    .limit(input.tailLimit + 1);
  const truncated = tail.length > input.tailLimit;
  return {
    snapshot: snapshot
      ? {
          id: snapshot.id,
          uptoSeq: snapshot.uptoSeq,
          state: Buffer.from(snapshot.state).toString('utf8'),
          contentHash: snapshot.contentHash,
          plaintext: snapshot.plaintext,
          compactedUpdates: snapshot.compactedUpdates,
          createdAt: snapshot.createdAt.toISOString(),
        }
      : null,
    tail: tail.slice(0, input.tailLimit).map((row) => ({
      seq: row.seq,
      payload: Buffer.from(row.payload).toString('utf8'),
      contentHash: row.contentHash,
      actorId: row.actorId,
      createdAt: row.createdAt.toISOString(),
    })),
    truncated,
  };
}
