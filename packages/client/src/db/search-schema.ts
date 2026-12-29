import { sql } from 'drizzle-orm';
import {
  bigint,
  check,
  customType,
  index,
  integer,
  pgTable,
  uuid,
  text,
  timestamp,
  uniqueIndex,
} from 'drizzle-orm/pg-core';
import { user } from './auth-schema';
import { nodes } from './nodes-schema';
import { workspaceIdColumn, workspaceIdNotNullCheck } from './workspace-id-column';

/**
 * DB slice 7 foundation (PLAN row 120, issue #299): unified full-text
 * search projection. Source rows stay canonical in their own tables;
 * `search_chunks` is a rebuildable projection of chunked text, one row
 * per chunk, tenant-scoped by `user_id` until workspaces land (row 118).
 * `search_vector` is a generated tsvector (title weighted A, body B) with
 * a GIN index — writers never set it. A pg_trgm GIN index on `title`
 * serves fuzzy filename/title search; the query fuses both rankings.
 * `node_id` links chunks to the unified node identity when the entity
 * has one (cascade on purge). pgvector embeddings arrive with the
 * semantic-search pick; the projection shape does not change then.
 * Writers/search live in packages/server/src/search-projection.ts,
 * exposed as the `search` tRPC router (auto-MCP) and the
 * `search.reindex`/`search.remove` outbox topics.
 */

const tsvector = customType<{ data: string }>({
  dataType() {
    return 'tsvector';
  },
});

export const searchChunks = pgTable(
  'search_chunks',
  {
    id: bigint('id', { mode: 'number' }).generatedAlwaysAsIdentity().primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    workspaceId: workspaceIdColumn(),
    nodeId: uuid('node_id').references(() => nodes.id, { onDelete: 'cascade' }),
    entityType: text('entity_type').notNull(),
    entityId: text('entity_id').notNull(),
    chunkIndex: integer('chunk_index').notNull(),
    title: text('title').notNull().default(''),
    body: text('body').notNull(),
    searchVector: tsvector('search_vector').generatedAlwaysAs(
      sql`setweight(to_tsvector('simple', coalesce(title, '')), 'A') || setweight(to_tsvector('simple', coalesce(body, '')), 'B')`,
    ),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('search_chunks_workspace_idx').on(table.workspaceId, table.userId),
    workspaceIdNotNullCheck('search_chunks', table.workspaceId),
    uniqueIndex('search_chunks_entity_chunk_idx').on(
      table.userId,
      table.entityType,
      table.entityId,
      table.chunkIndex,
    ),
    index('search_chunks_vector_gin_idx').using('gin', table.searchVector),
    // pg_trgm fuzzy filename/title search (quick-open, typo tolerance);
    // the extension ships in the same migration as this index.
    index('search_chunks_title_trgm_gin_idx').using('gin', table.title.op('gin_trgm_ops')),
    index('search_chunks_workspace_node_idx').on(table.workspaceId, table.nodeId),
    index('search_chunks_user_entity_idx').on(table.userId, table.entityType),
    check('search_chunks_chunk_index_nonnegative', sql`${table.chunkIndex} >= 0`),
    check('search_chunks_body_nonempty', sql`length(${table.body}) > 0`),
  ],
);

export type SearchChunk = typeof searchChunks.$inferSelect;
export type NewSearchChunk = typeof searchChunks.$inferInsert;
