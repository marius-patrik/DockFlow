-- expand: hybrid lexical+semantic search (database.md §8, PLAN row 26).
-- Fixed-dimension embedding (384 floats, CHECK-enforced) + producing
-- model on search_chunks; Reciprocal Rank Fusion in search-projection.ts
-- fuses lexical, pg_trgm fuzzy and semantic cosine lists in one query.
-- pgvector HNSW expression index lands only where the extension is
-- available (maintenance_work_mem raised for the build); stock Postgres
-- no-ops and semantic ranking is exact cosine over scoped rows. The
-- HNSW block is SEARCH_EMBEDDING_HNSW_SQL verbatim
-- (packages/server/src/db/search-embedding-sql.ts), re-applied by db:push.
ALTER TABLE "search_chunks" ADD COLUMN "embedding" real[];--> statement-breakpoint
ALTER TABLE "search_chunks" ADD COLUMN "embedding_model" text;--> statement-breakpoint
ALTER TABLE "search_chunks" ADD CONSTRAINT "search_chunks_embedding_dimension" CHECK ("search_chunks"."embedding" is null or cardinality("search_chunks"."embedding") = 384);--> statement-breakpoint
ALTER TABLE "search_chunks" ADD CONSTRAINT "search_chunks_embedding_model_pair" CHECK (("search_chunks"."embedding" is null) = ("search_chunks"."embedding_model" is null));--> statement-breakpoint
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
