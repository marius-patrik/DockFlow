import { searchChunks } from '@dockflow/client/db/search-schema';
import { chunkSearchBody } from './chunk-search-body';
import { deleteSearchChunks } from './delete-search-chunks';
import type { SearchProjectionInput, SearchTx } from './search-projection';
import { optionalId } from './search-projection-optional-id';
import { requireNonEmpty } from './search-projection-require-non-empty';

/** Re-project one entity. Empty body clears its chunks (entity deleted/blank). */
export async function replaceSearchChunks(
  tx: SearchTx,
  input: SearchProjectionInput,
): Promise<number> {
  const userId = requireNonEmpty(input.userId, 'userId');
  const entityType = requireNonEmpty(input.entityType, 'entityType');
  const entityId = requireNonEmpty(input.entityId, 'entityId');
  const workspaceId = optionalId(input.workspaceId, 'workspaceId');
  const nodeId = optionalId(input.nodeId, 'nodeId');
  await deleteSearchChunks(tx, { userId, entityType, entityId });
  const chunks = chunkSearchBody(input.body);
  if (chunks.length === 0) return 0;
  await tx.insert(searchChunks).values(
    chunks.map((body, chunkIndex) => ({
      userId,
      workspaceId,
      nodeId,
      entityType,
      entityId,
      chunkIndex,
      title: input.title.trim(),
      body,
    })),
  );
  return chunks.length;
}
