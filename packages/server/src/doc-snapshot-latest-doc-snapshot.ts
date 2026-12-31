import { desc, eq } from 'drizzle-orm';
import type { AuditOutboxTx } from './audit-outbox';
import { docSnapshots } from './db/doc-log-schema';

export async function latestDocSnapshot(tx: AuditOutboxTx, nodeId: string) {
  const [row] = await tx
    .select()
    .from(docSnapshots)
    .where(eq(docSnapshots.nodeId, nodeId))
    .orderBy(desc(docSnapshots.uptoSeq))
    .limit(1);
  return row ?? null;
}
