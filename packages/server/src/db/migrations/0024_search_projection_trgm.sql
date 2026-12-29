-- DB slice 7 search projection (#299): pg_trgm powers the fuzzy
-- filename/title GIN index and the similarity ranking in search.query.
-- Trusted extension: the migrator role can create it on plain Postgres.
CREATE EXTENSION IF NOT EXISTS pg_trgm;--> statement-breakpoint
ALTER TABLE "search_chunks" ADD COLUMN "node_id" uuid;--> statement-breakpoint
ALTER TABLE "search_chunks" ADD CONSTRAINT "search_chunks_node_id_nodes_id_fk" FOREIGN KEY ("node_id") REFERENCES "public"."nodes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "search_chunks_title_trgm_gin_idx" ON "search_chunks" USING gin ("title" gin_trgm_ops);--> statement-breakpoint
CREATE INDEX "search_chunks_workspace_node_idx" ON "search_chunks" USING btree ("workspace_id","node_id");
