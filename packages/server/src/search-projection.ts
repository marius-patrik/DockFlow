import { type NewSearchChunk, searchChunks } from '@dockflow/client/db/search-schema';
import { and, eq, type SQL, sql } from 'drizzle-orm';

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
 * post-filtered. Ranking fuses the generated weighted tsvector
 * (title A, body B) with pg_trgm title similarity, so exact full-text
 * hits and fuzzy filename/title hits (typos, substrings, quick-open)
 * come back in one ranked list, best chunk per entity.
 */

export const SEARCH_CHUNK_CHARS = 1_000;
export const SEARCH_CHUNK_OVERLAP = 120;
/** Default pg_trgm similarity floor for fuzzy title hits (0..1). */
export const SEARCH_FUZZY_THRESHOLD = 0.3;
export const SEARCH_MAX_LIMIT = 100;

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
  /** Fused score: ts_rank + title trigram similarity. */
  rank: number;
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
}

type SearchDb = {
  execute: (query: SQL) => Promise<{ rows: Array<Record<string, unknown>> }>;
};

/** Ranked full-text + fuzzy-title search, hard-scoped to one user. */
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
  const result = await db.execute(sql`
    with cfg as (
      select set_config('pg_trgm.similarity_threshold', ${String(fuzzyThreshold)}, true)
    ),
    matched as (
      select entity_type, entity_id, node_id, title, body, updated_at,
        ts_rank(search_vector, websearch_to_tsquery('simple', ${scopedQuery}))
          + similarity(title, ${scopedQuery}) as rank,
        row_number() over (
          partition by entity_type, entity_id
          order by ts_rank(search_vector, websearch_to_tsquery('simple', ${scopedQuery}))
            + similarity(title, ${scopedQuery}) desc, chunk_index asc
        ) as best
      from search_chunks, cfg
      where user_id = ${scopedUser}
        ${workspaceFilter}
        ${typeFilter}
        and (
          search_vector @@ websearch_to_tsquery('simple', ${scopedQuery})
          or title % ${scopedQuery}
        )
    )
    select entity_type, entity_id, node_id, title,
      ts_headline('simple', body, websearch_to_tsquery('simple', ${scopedQuery})) as snippet,
      rank
    from matched
    where best = 1
    order by rank desc, updated_at desc, entity_type asc, entity_id asc
    limit ${limit}
  `);
  return result.rows.map((row) => ({
    entityType: String(row.entity_type),
    entityId: String(row.entity_id),
    nodeId: row.node_id === null || row.node_id === undefined ? null : String(row.node_id),
    title: String(row.title ?? ''),
    snippet: String(row.snippet ?? ''),
    rank: Number(row.rank ?? 0),
  }));
}
