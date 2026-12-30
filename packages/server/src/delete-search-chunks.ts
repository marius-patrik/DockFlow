import { and, eq } from 'drizzle-orm';
import { searchChunks } from './db/search-schema';
import type { SearchTx } from './search-projection';
import { requireNonEmpty } from './search-projection-require-non-empty';

/** Remove every chunk of one entity (trash/purge path). */
export async function deleteSearchChunks(
  tx: SearchTx,
  input: { userId: string; nodeId: string },
): Promise<void> {
  const userId = requireNonEmpty(input.userId, 'userId');
  const nodeId = requireNonEmpty(input.nodeId, 'nodeId');
  await tx
    .delete(searchChunks)
    .where(and(eq(searchChunks.userId, userId), eq(searchChunks.nodeId, nodeId)));
}
