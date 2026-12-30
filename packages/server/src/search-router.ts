import { searchChunks } from '@dockflow/client/db/search-schema';
import { count, eq } from 'drizzle-orm';
import { z } from 'zod';
import { deleteSearchChunks } from './delete-search-chunks';
import { protectedProcedure, t } from './procedure';
import { replaceSearchChunks } from './replace-search-chunks';
import { requireDb } from './require-db';
import { SEARCH_FUZZY_THRESHOLD, SEARCH_MAX_LIMIT, searchProjection } from './search-projection';

/**
 * Unified search API over the `search_chunks` projection (DB slice 7,
 * issue #299). Every procedure is owner-scoped to the session user;
 * `query` fuses full-text, pg_trgm fuzzy-title and semantic-embedding
 * hits by Reciprocal Rank Fusion in one SQL query (row 26).
 * Panels and agents index through `index` (or the `search.reindex`
 * outbox topic for non-blocking rebuilds) and clear through `remove`
 * on trash/purge. Like every tRPC procedure this is auto-exposed over
 * MCP with the same permissions — no bespoke search plumbing.
 */

/** One entity's indexable text; caps keep a runaway payload bounded. */
const MAX_INDEX_BODY_CHARS = 1_000_000;

const entityRef = {
  entityType: z.string().trim().min(1).max(64),
  entityId: z.string().trim().min(1).max(512),
};

export const searchRouter = t.router({
  query: protectedProcedure
    .input(
      z.object({
        query: z.string().trim().min(1).max(512),
        limit: z.number().int().min(1).max(SEARCH_MAX_LIMIT).default(20),
        fuzzyThreshold: z.number().min(0).max(1).default(SEARCH_FUZZY_THRESHOLD),
        workspaceId: z.string().uuid().optional(),
        entityTypes: z.array(z.string().trim().min(1).max(64)).max(32).optional(),
        queryEmbedding: z.array(z.number().finite()).length(SEARCH_EMBEDDING_DIMENSIONS).optional(),
        embeddingModel: z.string().trim().min(1).max(128).optional(),
        rrfK: z.number().min(1).max(10_000).default(SEARCH_RRF_K),
        semanticThreshold: z.number().min(-1).max(1).default(SEARCH_SEMANTIC_THRESHOLD),
      }),
    )
    .query(async ({ ctx, input }) => {
      const db = requireDb();
      const hits = await searchProjection(db, ctx.session.user.id, input.query, {
        limit: input.limit,
        fuzzyThreshold: input.fuzzyThreshold,
        workspaceId: input.workspaceId ?? null,
        ...(input.entityTypes ? { entityTypes: input.entityTypes } : {}),
        queryEmbedding: input.queryEmbedding ?? null,
        embeddingModel: input.embeddingModel ?? null,
        rrfK: input.rrfK,
        semanticThreshold: input.semanticThreshold,
      });
      return { hits };
    }),

  index: protectedProcedure
    .input(
      z.object({
        ...entityRef,
        title: z.string().max(2_048).default(''),
        body: z.string().max(MAX_INDEX_BODY_CHARS),
        workspaceId: z.string().uuid().optional(),
        nodeId: z.string().uuid().optional(),
        embeddings: z
          .array(z.array(z.number().finite()).length(SEARCH_EMBEDDING_DIMENSIONS).nullable())
          .max(4_096)
          .optional(),
        embeddingModel: z.string().trim().min(1).max(128).optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const db = requireDb();
      const chunks = await db.transaction(async (tx) =>
        replaceSearchChunks(tx, {
          userId: ctx.session.user.id,
          entityType: input.entityType,
          entityId: input.entityId,
          title: input.title,
          body: input.body,
          workspaceId: input.workspaceId ?? null,
          nodeId: input.nodeId ?? null,
          embeddings: input.embeddings ?? null,
          embeddingModel: input.embeddingModel ?? null,
        }),
      );
      return { chunks };
    }),

  remove: protectedProcedure.input(z.object({ ...entityRef })).mutation(async ({ ctx, input }) => {
    const db = requireDb();
    await db.transaction(async (tx) =>
      deleteSearchChunks(tx, {
        userId: ctx.session.user.id,
        entityType: input.entityType,
        entityId: input.entityId,
      }),
    );
    return { removed: true };
  }),

  stats: protectedProcedure.query(async ({ ctx }) => {
    const db = requireDb();
    const [row] = await db
      .select({ chunks: count() })
      .from(searchChunks)
      .where(eq(searchChunks.userId, ctx.session.user.id));
    return { chunks: row?.chunks ?? 0 };
  }),
});
