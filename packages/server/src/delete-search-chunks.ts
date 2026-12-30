import { searchChunks } from '@dockflow/client/db/search-schema';
import { and, eq } from 'drizzle-orm';
import type { SearchTx } from './search-projection';
import { requireNonEmpty } from './search-projection-require-non-empty';

/** Remove every chunk of one entity (trash/purge path). */
export async function deleteSearchChunks(
  tx: SearchTx,
  input: { userId: string; entityType: string; entityId: string },
): Promise<void> {
  const userId = requireNonEmpty(input.userId, 'userId');
  const entityType = requireNonEmpty(input.entityType, 'entityType');
  const entityId = requireNonEmpty(input.entityId, 'entityId');
  await tx
    .delete(searchChunks)
    .where(
      and(
        eq(searchChunks.userId, userId),
        eq(searchChunks.entityType, entityType),
        eq(searchChunks.entityId, entityId),
      ),
    );
}
