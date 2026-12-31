import { and, eq, inArray, sql } from 'drizzle-orm';
import type { AuditOutboxTx } from '../audit-outbox';
import { blobs, fileVersions } from '../db/blob-schema';
import { docVersions } from '../db/doc-log-schema';
import { writeAuditAndOutbox } from '../write-audit-and-outbox';
import type { VersionHistoryKind } from './list-node-versions';
import { selectPrunableVersions } from './select-prunable-versions';

/**
 * Explicit prune (database.md §10): deletes only the versions
 * `selectPrunableVersions` names — unnamed beyond the kept window,
 * never named, never the newest — under the transaction-local
 * append-only purge GUC, in the same transaction as its audit/outbox
 * row, and credits the workspace storage counter back by the pruned
 * logical bytes. Blob bytes are reclaimed later by the orphan GC
 * once no version references them. Idempotent: a second prune with
 * the same policy prunes nothing.
 */
export async function pruneNodeVersions(
  tx: AuditOutboxTx,
  input: {
    kind: VersionHistoryKind;
    nodeId: string;
    workspaceId: string;
    actorId: string;
    keepLatestUnnamed: number;
    requestId?: string | null | undefined;
  },
): Promise<{ prunedVersionNos: number[]; creditedBytes: number }> {
  const VersionTables = { doc: docVersions, file: fileVersions };
  const table = VersionTables[input.kind];
  const rows = await tx
    .select({
      versionNo: table.versionNo,
      name: table.name,
      sizeBytes: blobs.sizeBytes,
    })
    .from(table)
    .innerJoin(blobs, eq(blobs.sha256, table.blobSha))
    .where(and(eq(table.nodeId, input.nodeId), eq(table.workspaceId, input.workspaceId)));
  const prunedVersionNos = selectPrunableVersions(rows, input.keepLatestUnnamed);
  if (prunedVersionNos.length === 0) return { prunedVersionNos, creditedBytes: 0 };
  const creditedBytes = rows
    .filter((row) => prunedVersionNos.includes(row.versionNo))
    .reduce((sum, row) => sum + row.sizeBytes, 0);
  await tx.execute(sql`select set_config('app.append_only_purge', 'on', true)`);
  await tx
    .delete(table)
    .where(
      and(
        eq(table.nodeId, input.nodeId),
        eq(table.workspaceId, input.workspaceId),
        inArray(table.versionNo, prunedVersionNos),
      ),
    );
  await tx.execute(sql`select set_config('app.append_only_purge', 'off', true)`);
  await tx.execute(
    sql`update workspaces set storage_bytes = greatest(storage_bytes - ${creditedBytes}, 0) where id = ${input.workspaceId}`,
  );
  await writeAuditAndOutbox(tx, {
    userId: input.actorId,
    workspaceId: input.workspaceId,
    actorType: 'user',
    actorId: input.actorId,
    action: `${input.kind}.versions.pruned`,
    entityType: 'node',
    entityId: input.nodeId,
    metadata: { prunedVersionNos, keepLatestUnnamed: input.keepLatestUnnamed, creditedBytes },
    requestId: input.requestId ?? null,
    topic: `${input.kind}.versions.pruned`,
    payload: { workspaceId: input.workspaceId, nodeId: input.nodeId, prunedVersionNos },
  });
  return { prunedVersionNos, creditedBytes };
}
