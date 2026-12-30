import { chunkSearchBody } from './chunk-search-body';
import { searchChunks } from './db/search-schema';
import { deleteSearchChunks } from './delete-search-chunks';
import {
  type SearchProjectionInput,
  type SearchTx,
  validateSearchEmbedding,
} from './search-projection';
import { optionalId } from './search-projection-optional-id';
import { requireNonEmpty } from './search-projection-require-non-empty';

/** Re-project one entity. Empty body clears its chunks (entity deleted/blank). */
export async function replaceSearchChunks(
  tx: SearchTx,
  input: SearchProjectionInput,
): Promise<number> {
  const userId = requireNonEmpty(input.userId, 'userId');
  const nodeId = requireNonEmpty(input.nodeId, 'nodeId');
  const workspaceId = optionalId(input.workspaceId, 'workspaceId');
  await deleteSearchChunks(tx, { userId, nodeId });
  const chunks = chunkSearchBody(input.body);
  if (chunks.length === 0) return 0;
  const embeddings = input.embeddings ?? null;
  if (embeddings !== null && embeddings.length !== chunks.length) {
    throw new Error(
      `search projection: embeddings must align with chunks (${embeddings.length} for ${chunks.length} chunks)`,
    );
  }
  const validated = embeddings?.map((embedding) =>
    embedding === null ? null : validateSearchEmbedding(embedding, 'embeddings'),
  );
  const embeddingModel = optionalId(input.embeddingModel, 'embeddingModel');
  if (validated?.some((embedding) => embedding !== null) && !embeddingModel) {
    throw new Error('search projection: embeddingModel is required with embeddings');
  }
  await tx.insert(searchChunks).values(
    chunks.map((body, chunkIndex) => ({
      userId,
      // Omit when unknown: DEFAULT NULL + stamp trigger resolve the
      // owner's personal workspace (workspace_id is NOT NULL, row 21).
      ...(workspaceId ? { workspaceId } : {}),
      nodeId,
      chunkIndex,
      title: input.title.trim(),
      body,
      embedding: validated?.[chunkIndex] ?? null,
      embeddingModel: validated?.[chunkIndex] ? embeddingModel : null,
    })),
  );
  return chunks.length;
}
