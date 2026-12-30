import { docSnapshots, docUpdates } from '@dockflow/client/db/doc-log-schema';
import { and, eq, sql } from 'drizzle-orm';
import type { AuditOutboxTx } from './audit-outbox';
import { docPlaintextProjection } from './doc-plaintext-projection';
import type { DocCompactionResult, DocSnapshotPolicy } from './doc-snapshot';
import { latestDocSnapshot } from './doc-snapshot-latest-doc-snapshot';
import { tailStats } from './doc-snapshot-tail-stats';
import { shouldCompactDoc } from './should-compact-doc';

/**
 * Compact one node inside the caller's transaction. With
 * `force: false` the policy thresholds decide; `force: true` (the
 * explicit API/MCP call) snapshots whenever an uncovered update
 * exists. No uncovered update = honest no-op result, never a
 * duplicate snapshot. Caller owns node/workspace authorization;
 * workspaceId is re-checked against the covered updates so a
 * mismatched scope fails closed instead of snapshotting across
 * tenants.
 */
export async function compactDocNode(
  tx: AuditOutboxTx,
  input: {
    nodeId: string;
    workspaceId: string;
    actorId: string;
    policy: DocSnapshotPolicy;
    force?: boolean;
    now?: Date;
  },
): Promise<DocCompactionResult> {
  const snapshot = await latestDocSnapshot(tx, input.nodeId);
  const afterSeq = snapshot?.uptoSeq ?? 0;
  const tail = await tailStats(tx, input.nodeId, afterSeq);
  const base: DocCompactionResult = {
    compacted: false,
    snapshotId: snapshot?.id ?? null,
    uptoSeq: snapshot?.uptoSeq ?? null,
    compactedUpdates: 0,
    prunedUpdates: 0,
    updatesSinceSnapshot: tail.updates,
    bytesSinceSnapshot: tail.bytes,
  };
  if (tail.latestSeq === null) return base;
  if (
    !input.force &&
    !shouldCompactDoc({
      updatesSinceSnapshot: tail.updates,
      bytesSinceSnapshot: tail.bytes,
      policy: input.policy,
    })
  ) {
    return base;
  }
  const [latest] = await tx
    .select()
    .from(docUpdates)
    .where(and(eq(docUpdates.nodeId, input.nodeId), eq(docUpdates.seq, tail.latestSeq)))
    .limit(1);
  if (!latest) return base;
  if (latest.workspaceId !== input.workspaceId) {
    throw new Error('doc snapshot workspace mismatch: refusing cross-workspace compaction');
  }
  const state = Buffer.from(latest.update);
  const [inserted] = await tx
    .insert(docSnapshots)
    .values({
      nodeId: input.nodeId,
      workspaceId: input.workspaceId,
      uptoSeq: latest.seq,
      state,
      contentHash: latest.contentHash,
      plaintext: docPlaintextProjection(state.toString('utf8')),
      compactedUpdates: tail.updates,
      createdBy: input.actorId,
      createdAt: input.now ?? new Date(),
    })
    .onConflictDoNothing({ target: [docSnapshots.nodeId, docSnapshots.uptoSeq] })
    .returning({ id: docSnapshots.id });
  let prunedUpdates = 0;
  if (inserted && input.policy.pruneUpdates) {
    // Covered rows only, same transaction, audited-purge GUC the
    // append-only guard honours; reset before returning so the
    // caller's later writes stay guarded.
    await tx.execute(sql`select set_config('app.append_only_purge', 'on', true)`);
    const pruned = await tx
      .delete(docUpdates)
      .where(
        and(
          eq(docUpdates.nodeId, input.nodeId),
          eq(docUpdates.workspaceId, input.workspaceId),
          sql`${docUpdates.seq} <= ${latest.seq}`,
        ),
      )
      .returning({ seq: docUpdates.seq });
    await tx.execute(sql`select set_config('app.append_only_purge', 'off', true)`);
    prunedUpdates = pruned.length;
  }
  return {
    compacted: inserted !== undefined,
    snapshotId: inserted?.id ?? snapshot?.id ?? null,
    uptoSeq: latest.seq,
    compactedUpdates: inserted ? tail.updates : 0,
    prunedUpdates,
    updatesSinceSnapshot: inserted ? 0 : tail.updates,
    bytesSinceSnapshot: inserted ? 0 : tail.bytes,
  };
}
