import { docSnapshots, docUpdates } from '@dockflow/client/db/doc-log-schema';
import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import { and, asc, desc, eq, gt, sql } from 'drizzle-orm';
import type { AuditOutboxTx } from './audit-outbox';

/**
 * CRDT/update-log compaction (database.md §22, PLAN row 19): folds
 * `doc_updates` into `doc_snapshots(node_id, state, upto_seq)` with a
 * plaintext projection, so readers load snapshot + tail instead of
 * replaying the whole log. The update payload today is the full
 * document state JSON (the collaboration room transforms ops in
 * memory; saves append state), so the snapshot state is the latest
 * covered update's bytes verbatim — when CRDT op bytes replace the
 * payload, this is the one place that merges them.
 *
 * Thresholds are account settings, never a hardcoded gate:
 * `database.docSnapshotUpdateThreshold` /
 * `database.docSnapshotByteThreshold` decide when a save compacts,
 * `database.docSnapshotPruneUpdates` opts into deleting covered
 * updates (default off: history is the product, §4). Pruning runs
 * under the transaction-local audited-purge GUC the append-only
 * guard honours, inside the same transaction as the snapshot, and
 * only ever removes rows the new snapshot covers.
 */

export interface DocSnapshotPolicy {
  /** Compact once this many updates sit past the latest snapshot. */
  updateThreshold: number;
  /** Compact once this many payload bytes sit past the snapshot. */
  byteThreshold: number;
  /** Delete covered updates after snapshotting (opt-in). */
  pruneUpdates: boolean;
  /** Coalesce unnamed doc-update appends inside this window (§19); 0 = every save. */
  docUpdateCoalesceMs: number;
}

export const DOC_SNAPSHOT_DEFAULT_POLICY: DocSnapshotPolicy = {
  updateThreshold: 100,
  byteThreshold: 1_048_576,
  pruneUpdates: false,
  docUpdateCoalesceMs: 0,
};

function boundedInt(value: unknown, fallback: number, min: number, max: number): number {
  const n = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, Math.trunc(n)));
}

/** Resolve the policy from stored settings values; junk falls back. */
export function resolveDocSnapshotPolicy(
  data: Record<string, unknown> | undefined,
): DocSnapshotPolicy {
  return {
    updateThreshold: boundedInt(
      data?.['database.docSnapshotUpdateThreshold'],
      DOC_SNAPSHOT_DEFAULT_POLICY.updateThreshold,
      1,
      100_000,
    ),
    byteThreshold: boundedInt(
      data?.['database.docSnapshotByteThreshold'],
      DOC_SNAPSHOT_DEFAULT_POLICY.byteThreshold,
      1024,
      67_108_864,
    ),
    pruneUpdates: data?.['database.docSnapshotPruneUpdates'] === true,
    docUpdateCoalesceMs: boundedInt(data?.['database.docUpdateCoalesceMs'], 0, 0, 3_600_000),
  };
}

/** Pure compaction decision, unit-tested without a database. */
export function shouldCompactDoc(input: {
  updatesSinceSnapshot: number;
  bytesSinceSnapshot: number;
  policy: DocSnapshotPolicy;
}): boolean {
  if (input.updatesSinceSnapshot <= 0) return false;
  return (
    input.updatesSinceSnapshot >= input.policy.updateThreshold ||
    input.bytesSinceSnapshot >= input.policy.byteThreshold
  );
}

function collectText(node: unknown, out: string[]): void {
  if (node === null || typeof node !== 'object') return;
  const record = node as Record<string, unknown>;
  if (typeof record.text === 'string') out.push(record.text);
  if (Array.isArray(record.content)) {
    for (const child of record.content) collectText(child, out);
  }
}

/**
 * Plaintext projection of a state payload: source text when the
 * document carries it, else the text nodes of the rich content,
 * else empty. Unparseable payloads project to empty rather than
 * failing the snapshot — state bytes stay authoritative.
 */
export function docPlaintextProjection(payload: string): string {
  let parsed: unknown;
  try {
    parsed = JSON.parse(payload);
  } catch (error) {
    ignoreCaughtError(
      'doc snapshot plaintext projection',
      error,
      'unparseable payloads project to empty; state bytes stay authoritative',
    );
    return '';
  }
  if (parsed === null || typeof parsed !== 'object') return '';
  const record = parsed as Record<string, unknown>;
  if (typeof record.sourceText === 'string' && record.sourceText.trim()) {
    return record.sourceText;
  }
  const parts: string[] = [];
  collectText(record.content, parts);
  return parts.join(' ').replace(/\s+/g, ' ').trim();
}

export interface DocCompactionResult {
  compacted: boolean;
  snapshotId: string | null;
  uptoSeq: number | null;
  compactedUpdates: number;
  prunedUpdates: number;
  updatesSinceSnapshot: number;
  bytesSinceSnapshot: number;
}

interface TailStats {
  updates: number;
  bytes: number;
  latestSeq: number | null;
}

async function tailStats(tx: AuditOutboxTx, nodeId: string, afterSeq: number): Promise<TailStats> {
  const [row] = await tx
    .select({
      updates: sql<number>`count(*)::int`,
      bytes: sql<number>`coalesce(sum(pg_column_size(${docUpdates.update})), 0)::bigint`,
      latestSeq: sql<number | null>`max(${docUpdates.seq})`,
    })
    .from(docUpdates)
    .where(and(eq(docUpdates.nodeId, nodeId), gt(docUpdates.seq, afterSeq)));
  return {
    updates: row?.updates ?? 0,
    bytes: Number(row?.bytes ?? 0),
    latestSeq:
      row?.latestSeq === null || row?.latestSeq === undefined ? null : Number(row.latestSeq),
  };
}

async function latestDocSnapshot(tx: AuditOutboxTx, nodeId: string) {
  const [row] = await tx
    .select()
    .from(docSnapshots)
    .where(eq(docSnapshots.nodeId, nodeId))
    .orderBy(desc(docSnapshots.uptoSeq))
    .limit(1);
  return row ?? null;
}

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
