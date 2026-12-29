import { searchChunks } from '@dockflow/client/db/search-schema';
import { and, eq, sql } from 'drizzle-orm';

/**
 * Search projection writer + query (PLAN row 120, issue #299).
 * `replaceSearchChunks` re-projects one entity inside the caller's
 * transaction: delete-then-insert, so a rolled-back business write never
 * leaves stale chunks and a committed one never misses them. Search is
 * always user-scoped (fail-closed: empty user/query throws) and ranks
 * title hits above body hits via the generated weighted tsvector.
 */

export const SEARCH_CHUNK_CHARS = 1_000;
export const SEARCH_CHUNK_OVERLAP = 120;

export interface SearchProjectionInput {
  userId: string;
  entityType: string;
  entityId: string;
  title: string;
  body: string;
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

// Method syntax keeps the structural tx bivariant, so a real Drizzle
// transaction satisfies it without casts at call sites.
type SearchTx = {
  delete(table: typeof searchChunks): {
    where(condition: unknown): PromiseLike<unknown>;
  };
  insert(table: typeof searchChunks): {
    values(rows: Array<Record<string, unknown>>): PromiseLike<unknown>;
  };
};

/** Re-project one entity. Empty body clears its chunks (entity deleted/blank). */
export async function replaceSearchChunks(
  tx: SearchTx,
  input: SearchProjectionInput,
): Promise<number> {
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
  const chunks = chunkSearchBody(input.body);
  if (chunks.length === 0) return 0;
  await tx.insert(searchChunks).values(
    chunks.map((body, chunkIndex) => ({
      userId,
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
  title: string;
  snippet: string;
  rank: number;
}

type SearchDb = {
  execute: (query: unknown) => Promise<{ rows: Array<Record<string, unknown>> }>;
};

/** Ranked full-text search, hard-scoped to one user. */
export async function searchProjection(
  db: SearchDb,
  userId: string,
  query: string,
  limit = 20,
): Promise<SearchHit[]> {
  const scopedUser = requireNonEmpty(userId, 'userId');
  const scopedQuery = requireNonEmpty(query, 'query');
  const cappedLimit = Math.min(Math.max(Math.trunc(limit) || 20, 1), 100);
  const result = await db.execute(sql`
    select entity_type, entity_id, title,
      ts_headline('simple', body, websearch_to_tsquery('simple', ${scopedQuery})) as snippet,
      ts_rank(search_vector, websearch_to_tsquery('simple', ${scopedQuery})) as rank
    from search_chunks
    where user_id = ${scopedUser}
      and search_vector @@ websearch_to_tsquery('simple', ${scopedQuery})
    order by rank desc, updated_at desc
    limit ${cappedLimit}
  `);
  return result.rows.map((row) => ({
    entityType: String(row.entity_type),
    entityId: String(row.entity_id),
    title: String(row.title ?? ''),
    snippet: String(row.snippet ?? ''),
    rank: Number(row.rank ?? 0),
  }));
}
