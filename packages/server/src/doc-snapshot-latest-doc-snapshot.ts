import { docSnapshots } from '@dockflow/client/db/doc-log-schema';
import { desc, eq } from 'drizzle-orm';
import type { AuditOutboxTx } from './audit-outbox';

export async function latestDocSnapshot(tx: AuditOutboxTx, nodeId: string) {
  const [row] = await tx
    .select()
    .from(docSnapshots)
    .where(eq(docSnapshots.nodeId, nodeId))
    .orderBy(desc(docSnapshots.uptoSeq))
    .limit(1);
  return row ?? null;
}
