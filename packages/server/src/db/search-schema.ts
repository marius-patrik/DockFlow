import { sql } from 'drizzle-orm';
import {
  bigint,
  check,
  customType,
  index,
  integer,
  real,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';
import { user } from './auth-schema';
import { systemSchema } from './namespaces';
import { nodes } from './nodes-schema';
import { workspaceIdColumn } from './workspace-id-column';

/**
 * DB slice 7 foundation (PLAN row 120, issue #299): unified full-text
 * search projection. Source rows stay canonical in their own tables;
 * `search_chunks` is a rebuildable projection of chunked text, one row
 * per chunk, tenant-scoped by `user_id` until workspaces land (row 118).
 * `search_vector` is a generated tsvector (title weighted A, body B) with
 * a GIN index — writers never set it. A pg_trgm GIN index on `title`
 * serves fuzzy filename/title search; the query fuses both rankings.
 * `node_id` links chunks to the unified node identity when the entity
 * has one (cascade on purge). Semantic search (database.md §8):
 * `embedding` is a fixed-dimension (384) float array with its
 * `embedding_model` — the dimension is fixed per column by CHECK, so
 * a model change is a new column/migration, never mixed dimensions in
 * one column. The array shape keeps the core schema bootable on a
 * stock Postgres with no pgvector extension; where pgvector is
 * available, migration 0054 / `db:push` additionally create the HNSW
 * `vector_cosine_ops` expression index over the same values
 * (`packages/server/src/db/search-embedding-sql.ts`), and the query
 * sets `hnsw.iterative_scan` for permission-filtered scans.
 * Writers/search live in packages/server/src/search-projection.ts,
 * exposed as the `search` tRPC router (auto-MCP) and the
 * `search.reindex`/`search.remove` outbox topics.
 */

const tsvector = customType<{ data: string }>({
  dataType() {
    return 'tsvector';
  },
});

export const searchChunks = systemSchema.table(
  'search_chunks',
  {
    id: bigint('id', { mode: 'number' }).generatedAlwaysAsIdentity().primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    workspaceId: workspaceIdColumn(),
    /** The indexed entity is a node (row 13): no polymorphic
     * (entity_type, entity_id) key; kind reads through `nodes`. */
    nodeId: uuid('node_id')
      .notNull()
      .references(() => nodes.id, { onDelete: 'cascade' }),
    chunkIndex: integer('chunk_index').notNull(),
    title: text('title').notNull().default(''),
    body: text('body').notNull(),
    embedding: real('embedding').array(),
    embeddingModel: text('embedding_model'),
    searchVector: tsvector('search_vector').generatedAlwaysAs(
      sql`setweight(to_tsvector('simple', coalesce(title, '')), 'A') || setweight(to_tsvector('simple', coalesce(body, '')), 'B')`,
    ),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('search_chunks_workspace_idx').on(table.workspaceId, table.userId),
    uniqueIndex('search_chunks_node_chunk_idx').on(table.userId, table.nodeId, table.chunkIndex),
    index('search_chunks_vector_gin_idx').using('gin', table.searchVector),
    // pg_trgm fuzzy filename/title search (quick-open, typo tolerance);
    // the extension ships in the same migration as this index.
    index('search_chunks_title_trgm_gin_idx').using('gin', table.title.op('gin_trgm_ops')),
    index('search_chunks_node_idx').on(table.nodeId),
    check('search_chunks_chunk_index_nonnegative', sql`${table.chunkIndex} >= 0`),
    check('search_chunks_body_nonempty', sql`length(${table.body}) > 0`),
    // Fixed dimension per column (pgvector operational rule, §8):
    // 384 floats, always paired with the model that produced them.
    check(
      'search_chunks_embedding_dimension',
      sql`${table.embedding} is null or cardinality(${table.embedding}) = 384`,
    ),
    check(
      'search_chunks_embedding_model_pair',
      sql`(${table.embedding} is null) = (${table.embeddingModel} is null)`,
    ),
  ],
);

export type SearchChunk = typeof searchChunks.$inferSelect;
export type NewSearchChunk = typeof searchChunks.$inferInsert;
