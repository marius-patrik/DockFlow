import { docUpdates } from '@dockflow/client/db/doc-log-schema';
import { and, eq, gt, sql } from 'drizzle-orm';
import type { AuditOutboxTx } from './audit-outbox';
import type { TailStats } from './doc-snapshot';

export async function tailStats(
  tx: AuditOutboxTx,
  nodeId: string,
  afterSeq: number,
): Promise<TailStats> {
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
