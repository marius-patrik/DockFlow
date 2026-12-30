import { type NewSearchChunk, searchChunks } from '@dockflow/client/db/search-schema';
import { and, eq, type SQL, sql } from 'drizzle-orm';
import { SEARCH_EMBEDDING_DIMENSIONS } from './db/search-embedding-sql';

/**
 * Search projection writer + query (PLAN row 23, issue #299;
 * `.agents/notes/plans/database-design.md` D8 / slice 7).
 * `replaceSearchChunks` re-projects one entity inside the caller's
 * transaction: delete-then-insert, so a rolled-back business write never
 * leaves stale chunks and a committed one never misses them. The same
 * writer runs from the outbox consumer (`search.reindex` /
 * `search.remove` topics, `outbox-consumers.ts`) for rebuilds that must
 * not block the business write, and from the `search.index` procedure
 * (auto-exposed over MCP like every tRPC procedure).
 *
 * Search is always owner-scoped in the query itself (fail-closed:
 * empty user/query throws; optional workspace narrows further), never
 * post-filtered. Ranking is hybrid Reciprocal Rank Fusion in one SQL
 * query (database.md §8, PLAN row 26): the generated weighted
 * tsvector (title A, body B), pg_trgm title similarity (typos,
 * substrings, quick-open) and — when the caller supplies a query
 * embedding from the same model that indexed the chunks — semantic
 * cosine over the fixed-dimension embedding each produce a ranked
 * list inside the permission scope, and RRF (`1 / (k + rank)` summed
 * across lists, k configurable) fuses them, best chunk per entity.
 * The query sets `hnsw.iterative_scan` transaction-locally so a
 * permission-filtered HNSW scan keeps returning rows where pgvector
 * provides the index (`db/search-embedding-sql.ts`); without
 * pgvector the cosine is exact over the scoped rows.
 */

export const SEARCH_CHUNK_CHARS = 1_000;
export const SEARCH_CHUNK_OVERLAP = 120;
/** Default pg_trgm similarity floor for fuzzy title hits (0..1). */
export const SEARCH_FUZZY_THRESHOLD = 0.3;
export const SEARCH_MAX_LIMIT = 100;
export { SEARCH_EMBEDDING_DIMENSIONS };
/** Reciprocal Rank Fusion constant (Cormack et al.); larger = flatter. */
export const SEARCH_RRF_K = 60;
/** Default cosine floor for a semantic-only hit to enter fusion. */
export const SEARCH_SEMANTIC_THRESHOLD = 0.2;

/**
 * Validate one embedding against the fixed column dimension.
 * Returns a plain number array; throws naming the field otherwise.
 */
export function validateSearchEmbedding(value: readonly number[], field = 'embedding'): number[] {
  if (value.length !== SEARCH_EMBEDDING_DIMENSIONS) {
    throw new Error(
      `search projection: ${field} must have ${SEARCH_EMBEDDING_DIMENSIONS} dimensions, got ${value.length}`,
    );
  }
  const embedding = value.map((component) => {
    if (!Number.isFinite(component)) {
      throw new Error(`search projection: ${field} components must be finite numbers`);
    }
    return component;
  });
  if (embedding.every((component) => component === 0)) {
    throw new Error(`search projection: ${field} must not be the zero vector`);
  }
  return embedding;
}

/** Reciprocal Rank Fusion score for one hit across ranked lists. */
export function reciprocalRankFusion(
  ranks: readonly (number | null | undefined)[],
  k: number = SEARCH_RRF_K,
): number {
  if (!Number.isFinite(k) || k < 1) {
    throw new Error(`search projection: rrfK must be at least 1, got ${k}`);
  }
  let score = 0;
  for (const rank of ranks) {
    if (rank === null || rank === undefined) continue;
    if (!Number.isSafeInteger(rank) || rank < 1) {
      throw new Error(`search projection: rank must be a positive integer, got ${rank}`);
    }
    score += 1 / (k + rank);
  }
  return score;
}

export interface SearchProjectionInput {
  userId: string;
  entityType: string;
  entityId: string;
  title: string;
  body: string;
  /** Workspace the entity lives in; stamped explicitly when known. */
  workspaceId?: string | null;
  /** Node identity row for the entity, when it has one (FK cascade). */
  nodeId?: string | null;
  /**
   * Per-chunk embeddings aligned with the chunked body (null = chunk
   * has no embedding). Length must equal the chunk count when given.
   */
  embeddings?: readonly (readonly number[] | null)[] | null;
  /** Model that produced `embeddings`; required with any embedding. */
  embeddingModel?: string | null;
}

/** Split body text into overlapping chunks on whitespace boundaries. */
export function chunkSearchBody(body: string): string[] {
  const text = body.trim();
  if (!text) return [];
  if (text.length <= SEARCH_CHUNK_CHARS) return [text];
  const chunks: string[] = [];
  let start = 0;
  while (start < text.length) {
    let end = Math.min(start + SEARCH_CHUNK_CHARS, text.length);
    if (end < text.length) {
      const boundary = text.lastIndexOf(' ', end);
      if (boundary > start + SEARCH_CHUNK_CHARS / 2) end = boundary;
    }
    chunks.push(text.slice(start, end).trim());
    if (end >= text.length) break;
    start = Math.max(end - SEARCH_CHUNK_OVERLAP, start + 1);
    const nextSpace = text.indexOf(' ', start);
    if (nextSpace > start && nextSpace < end) start = nextSpace + 1;
  }
  return chunks.filter(Boolean);
}

function requireNonEmpty(value: string, field: string): string {
  const trimmed = value.trim();
  if (!trimmed) throw new Error(`search projection: ${field} must not be empty`);
  return trimmed;
}

function optionalId(value: string | null | undefined, field: string): string | null {
  if (value === null || value === undefined) return null;
  return requireNonEmpty(value, field);
}

/**
 * The slice of a Drizzle transaction this writer uses, typed with the
 * real condition/row types so a `PgTransaction` satisfies it directly
 * (an `unknown` parameter here is contravariantly unsatisfiable).
 */
type SearchTx = {
  delete: (table: typeof searchChunks) => {
    where: (condition: SQL | undefined) => PromiseLike<unknown>;
  };
  insert: (table: typeof searchChunks) => {
    values: (rows: NewSearchChunk[]) => PromiseLike<unknown>;
  };
};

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
      entityType,
      entityId,
      chunkIndex,
      title: input.title.trim(),
      body,
      embedding: validated?.[chunkIndex] ?? null,
      embeddingModel: validated?.[chunkIndex] ? embeddingModel : null,
    })),
  );
  return chunks.length;
}

export interface SearchHit {
  entityType: string;
  entityId: string;
  nodeId: string | null;
  title: string;
  snippet: string;
  /** Reciprocal Rank Fusion score across the ranked lists. */
  rank: number;
  /** Per-list scores of the winning chunk; null = not in that list. */
  scores: {
    lexical: number | null;
    fuzzy: number | null;
    semantic: number | null;
  };
}

export interface SearchProjectionOptions {
  /** Max entities returned, clamped to 1..SEARCH_MAX_LIMIT. */
  limit?: number;
  /** pg_trgm title-similarity floor for fuzzy hits, 0..1. */
  fuzzyThreshold?: number;
  /** Narrow to one workspace (in-query permission filter). */
  workspaceId?: string | null;
  /** Narrow to these entity types. */
  entityTypes?: readonly string[];
  /**
   * Query embedding for the semantic list; only chunks indexed with
   * the same `embeddingModel` participate. Omit for lexical+fuzzy.
   */
  queryEmbedding?: readonly number[] | null;
  /** Model that produced `queryEmbedding`; required with it. */
  embeddingModel?: string | null;
  /** Reciprocal Rank Fusion constant, default SEARCH_RRF_K. */
  rrfK?: number;
  /** Cosine floor for semantic hits, -1..1. */
  semanticThreshold?: number;
}

type SearchDb = {
  execute: (query: SQL) => Promise<{ rows: Array<Record<string, unknown>> }>;
};

/** Hybrid RRF search (lexical + fuzzy + semantic), hard-scoped to one user. */
export async function searchProjection(
  db: SearchDb,
  userId: string,
  query: string,
  options: SearchProjectionOptions = {},
): Promise<SearchHit[]> {
  const scopedUser = requireNonEmpty(userId, 'userId');
  const scopedQuery = requireNonEmpty(query, 'query');
  const limit = Math.min(Math.max(Math.trunc(options.limit ?? 20) || 20, 1), SEARCH_MAX_LIMIT);
  const fuzzyThreshold = options.fuzzyThreshold ?? SEARCH_FUZZY_THRESHOLD;
  if (!(fuzzyThreshold >= 0 && fuzzyThreshold <= 1)) {
    throw new Error('search projection: fuzzyThreshold must be between 0 and 1');
  }
  const workspaceId = optionalId(options.workspaceId, 'workspaceId');
  const entityTypes = (options.entityTypes ?? []).map((type) =>
    requireNonEmpty(type, 'entityTypes'),
  );
  const workspaceFilter = workspaceId ? sql`and workspace_id = ${workspaceId}` : sql``;
  const typeFilter = entityTypes.length
    ? sql`and entity_type in (${sql.join(
        entityTypes.map((type) => sql`${type}`),
        sql`, `,
      )})`
    : sql``;
  const rrfK = options.rrfK ?? SEARCH_RRF_K;
  if (!Number.isFinite(rrfK) || rrfK < 1 || rrfK > 10_000) {
    throw new Error('search projection: rrfK must be between 1 and 10000');
  }
  const semanticThreshold = options.semanticThreshold ?? SEARCH_SEMANTIC_THRESHOLD;
  if (!(semanticThreshold >= -1 && semanticThreshold <= 1)) {
    throw new Error('search projection: semanticThreshold must be between -1 and 1');
  }
  const queryEmbedding = options.queryEmbedding
    ? validateSearchEmbedding(options.queryEmbedding, 'queryEmbedding')
    : null;
  const embeddingModel = optionalId(options.embeddingModel, 'embeddingModel');
  if (queryEmbedding && !embeddingModel) {
    throw new Error('search projection: embeddingModel is required with queryEmbedding');
  }
  // Validated finite numbers only, so the literal array is safe SQL
  // and binds identically on every driver.
  const semanticScore = queryEmbedding
    ? sql`case when embedding is not null and embedding_model = ${embeddingModel} then (
          select sum(a * b) / nullif(sqrt(sum(a * a)) * sqrt(sum(b * b)), 0)
          from unnest(embedding) with ordinality as chunk_vec(a, i)
          join unnest(array[${sql.raw(queryEmbedding.map((n) => String(n)).join(','))}]::real[])
            with ordinality as query_vec(b, i) using (i)
        ) end`
    : sql`null::double precision`;
  const result = await db.execute(sql`
    with cfg as (
      select set_config('pg_trgm.similarity_threshold', ${String(fuzzyThreshold)}, true),
        set_config('hnsw.iterative_scan', 'relaxed_order', true)
    ),
    scoped as (
      select id, entity_type, entity_id, node_id, title, body, chunk_index, updated_at,
        search_vector @@ websearch_to_tsquery('simple', ${scopedQuery}) as lexical_match,
        ts_rank(search_vector, websearch_to_tsquery('simple', ${scopedQuery})) as lexical_score,
        title % ${scopedQuery} as fuzzy_match,
        similarity(title, ${scopedQuery}) as fuzzy_score,
        ${semanticScore} as semantic_score
      from search_chunks, cfg
      where user_id = ${scopedUser}
        ${workspaceFilter}
        ${typeFilter}
    ),
    matched as (
      select *,
        semantic_score is not null and semantic_score >= ${semanticThreshold} as semantic_match
      from scoped
      where lexical_match or fuzzy_match
        or (semantic_score is not null and semantic_score >= ${semanticThreshold})
    ),
    ranked as (
      select *,
        case when lexical_match then row_number() over (
          partition by lexical_match
          order by lexical_score desc, chunk_index asc, id asc) end as lexical_rank,
        case when fuzzy_match then row_number() over (
          partition by fuzzy_match
          order by fuzzy_score desc, chunk_index asc, id asc) end as fuzzy_rank,
        case when semantic_match then row_number() over (
          order by semantic_score desc, chunk_index asc, id asc) end as semantic_rank
      from matched
    ),
    fused as (
      select *,
        coalesce(1.0 / (${rrfK} + lexical_rank), 0)
          + coalesce(1.0 / (${rrfK} + fuzzy_rank), 0)
          + coalesce(1.0 / (${rrfK} + semantic_rank), 0) as rank,
        row_number() over (
          partition by entity_type, entity_id
          order by coalesce(1.0 / (${rrfK} + lexical_rank), 0)
            + coalesce(1.0 / (${rrfK} + fuzzy_rank), 0)
            + coalesce(1.0 / (${rrfK} + semantic_rank), 0) desc,
            chunk_index asc, id asc
        ) as best
      from ranked
    )
    select entity_type, entity_id, node_id, title,
      ts_headline('simple', body, websearch_to_tsquery('simple', ${scopedQuery})) as snippet,
      rank,
      case when lexical_match then lexical_score end as lexical_score,
      case when fuzzy_match then fuzzy_score end as fuzzy_score,
      case when semantic_match then semantic_score end as semantic_score
    from fused
    where best = 1
    order by rank desc, updated_at desc, entity_type asc, entity_id asc
    limit ${limit}
  `);
  const scoreOrNull = (value: unknown): number | null =>
    value === null || value === undefined ? null : Number(value);
  return result.rows.map((row) => ({
    entityType: String(row.entity_type),
    entityId: String(row.entity_id),
    nodeId: row.node_id === null || row.node_id === undefined ? null : String(row.node_id),
    title: String(row.title ?? ''),
    snippet: String(row.snippet ?? ''),
    rank: Number(row.rank ?? 0),
    scores: {
      lexical: scoreOrNull(row.lexical_score),
      fuzzy: scoreOrNull(row.fuzzy_score),
      semantic: scoreOrNull(row.semantic_score),
    },
  }));
}
