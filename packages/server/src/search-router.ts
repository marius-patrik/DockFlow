import { z } from 'zod';
import { protectedProcedure, requireDb, t } from './procedure';
import { searchProjection } from './search-projection';

/**
 * Full-text search over the promoted projections (database.md §3):
 * document plaintext and sheet cells are projected into
 * `search_chunks` on save, so they are queryable here — and, like every
 * procedure, as an MCP tool (`dockflow_search_query`) — instead of
 * living only inside JSONB payloads. Results are hard-scoped to the
 * signed-in account by `searchProjection`.
 */
export const searchRouter = t.router({
  query: protectedProcedure
    .input(
      z.object({
        query: z.string().trim().min(1).max(500),
        limit: z.number().int().min(1).max(100).default(20),
      }),
    )
    .query(async ({ ctx, input }) =>
      searchProjection(requireDb() as never, ctx.session.user.id, input.query, input.limit),
    ),
});
