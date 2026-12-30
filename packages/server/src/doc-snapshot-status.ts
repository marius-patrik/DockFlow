import { docSnapshots } from '@dockflow/client/db/doc-log-schema';
import { eq, sql } from 'drizzle-orm';
import type { AuditOutboxTx } from './audit-outbox';
import { latestDocSnapshot } from './doc-snapshot-latest-doc-snapshot';
import { tailStats } from './doc-snapshot-tail-stats';

export async function docSnapshotStatus(tx: AuditOutboxTx, nodeId: string) {
  const snapshot = await latestDocSnapshot(tx, nodeId);
  const tail = await tailStats(tx, nodeId, snapshot?.uptoSeq ?? 0);
  const [count] = await tx
    .select({ snapshots: sql<number>`count(*)::int` })
    .from(docSnapshots)
    .where(eq(docSnapshots.nodeId, nodeId));
  return {
    snapshots: count?.snapshots ?? 0,
    latestUptoSeq: snapshot?.uptoSeq ?? null,
    latestSnapshotAt: snapshot?.createdAt.toISOString() ?? null,
    plaintext: snapshot?.plaintext ?? null,
    updatesSinceSnapshot: tail.updates,
    bytesSinceSnapshot: tail.bytes,
    latestSeq: tail.latestSeq,
  };
}
