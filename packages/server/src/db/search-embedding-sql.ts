/**
 * pgvector operational rules for hybrid search (database.md §8,
 * PLAN row 26), applied wherever the extension exists:
 *
 * - dimension fixed per column: `search_chunks.embedding` is a
 *   384-float array (CHECK-enforced in `search-schema.ts`); the HNSW
 *   expression index casts to `vector(384)`, so a different model
 *   dimension is a new column + index, never mixed values;
 * - `maintenance_work_mem` is raised for the index build only
 *   (transaction-local), so HNSW construction does not spill at the
 *   default 64 MB on a large projection;
 * - filtered scans use iterative scans: the search query sets
 *   `hnsw.iterative_scan = relaxed_order` transaction-locally
 *   (`search-projection.ts`), so permission/workspace filtering over
 *   an HNSW-ordered scan keeps returning rows instead of stopping at
 *   the first filtered-out candidates.
 *
 * The core schema stays bootable on stock Postgres: when pgvector is
 * not available (embedded cluster, `postgres:17-alpine`) this block
 * is a no-op and semantic ranking runs as exact cosine over the
 * permission-scoped rows in the same RRF query; when pgvector is
 * available the extension + HNSW index land here. Carried verbatim
 * by migration 0054 and re-applied by `db:push` convergence.
 */
export const SEARCH_EMBEDDING_DIMENSIONS = 384;

export const SEARCH_EMBEDDING_HNSW_SQL = `
do $$
begin
  if exists (select 1 from pg_available_extensions where name = 'vector') then
    execute 'create extension if not exists vector';
    execute 'set local maintenance_work_mem = ''256MB''';
    execute 'create index if not exists search_chunks_embedding_hnsw_idx '
      || 'on public.search_chunks using hnsw '
      || '(((''['' || array_to_string(embedding, '','') || '']'')::vector(384)) vector_cosine_ops) '
      || 'where embedding is not null';
  end if;
exception
  when insufficient_privilege or feature_not_supported then
    raise notice 'pgvector HNSW index not created (extension unavailable or not permitted); semantic search runs exact cosine over scoped rows';
end $$;
`;
