import { createHash } from 'node:crypto';
import { blobs } from '@dockflow/client/db/blob-schema';
import { docUpdates, docVersions } from '@dockflow/client/db/doc-log-schema';
import { desc, eq, sql } from 'drizzle-orm';
import type { AuditOutboxTx } from './audit-outbox';

/**
 * Append-only document history writer (database.md §4, PLAN row 25).
 * Called inside the document save transaction: an unchanged state
 * appends nothing (content-hash dedupe against the latest update),
 * a changed state appends one `doc_updates` row, and a throttled
 * snapshot (first save, or the previous version is at least
 * `DOC_VERSION_THROTTLE_MS` old) records a `doc_versions` row over
 * the content-addressed blob catalogue — restore is a new version,
 * never a rewrite. Named snapshots pass `name` and always record.
 */

export const DOC_VERSION_THROTTLE_MS = 10 * 60 * 1000;

/** Pure throttle decision, unit-tested without a database. */
export function shouldRecordDocVersion(input: {
  lastVersionAt: Date | null;
  now: Date;
  name?: string | null | undefined;
}): boolean {
  if (input.name?.trim()) return true;
  if (!input.lastVersionAt) return true;
  return input.now.getTime() - input.lastVersionAt.getTime() >= DOC_VERSION_THROTTLE_MS;
}

/**
 * Pure coalescing decision (database.md §19 write scaling): an
 * unnamed save inside the account's coalesce window of the latest
 * append folds into that append instead of writing another
 * full-state row — the document state itself is saved by the
 * caller either way, history catches up on the first save after
 * the window. Named snapshots and a zero window never coalesce.
 */
export function shouldCoalesceDocUpdate(input: {
  lastAppendAt: Date | null;
  now: Date;
  name?: string | null | undefined;
  coalesceMs: number;
}): boolean {
  if (input.name?.trim()) return false;
  if (!input.lastAppendAt || input.coalesceMs <= 0) return false;
  return input.now.getTime() - input.lastAppendAt.getTime() < input.coalesceMs;
}

export interface AppendDocUpdateInput {
  nodeId: string;
  workspaceId: string;
  actorId: string;
  /** Serialized document state; stored as the update payload + snapshot bytes. */
  payload: string;
  name?: string | null | undefined;
  now?: Date;
  /** Account coalesce window (`database.docUpdateCoalesceMs`); 0 = append every save. */
  coalesceMs?: number;
}

export interface AppendDocUpdateResult {
  appended: boolean;
  /** True when the save folded into the latest append (§19 coalescing). */
  coalesced?: boolean;
  versionNo: number | null;
  contentHash: string;
}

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
