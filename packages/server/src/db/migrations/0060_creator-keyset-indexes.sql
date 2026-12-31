-- idempotent: DROP IF EXISTS + CREATE IF NOT EXISTS, so applying
-- on a push-converged host (index already present) converges.
-- expand: creator-list keyset pagination (database.md §22).
-- dockflow_legacy_node_id is the SQL twin of legacyNodeId
-- (nodes-backfill.ts) so the seven creator lists anti-join
-- trashed identity rows inside the paging query; verbatim
-- copy of LEGACY_NODE_ID_SQL (db/legacy-node-id-sql.ts),
-- which db-push re-applies for push-only hosts. The owner
-- indexes widen to the (updated_at, id) desc page order,
-- same names, wider keys; previous app version unaffected.
-- IF EXISTS: dev migration 0043 already dropped the
-- prefix-redundant document_states_user_idx; this recreates
-- it widened to the keyset order.
-- Renumbered 0056 on fix-forward onto dev (dev migrations
-- through 0052); originally 0044 on the keyset stack.
create or replace function dockflow_legacy_node_id(owner_id text, kind text, source_id bigint)
returns uuid
language sql
immutable
as $$
  select (
    substr(h, 1, 8) || '-' || substr(h, 9, 4) || '-' ||
    lpad(to_hex(128 + (('x' || substr(h, 13, 2))::bit(8)::int & 15)), 2, '0') ||
    substr(h, 15, 2) || '-' ||
    lpad(to_hex(128 + (('x' || substr(h, 17, 2))::bit(8)::int & 63)), 2, '0') ||
    substr(h, 19, 2) || '-' || substr(h, 21, 12)
  )::uuid
  from (
    select encode(
      sha256(convert_to(
        'dockflow-node:' || owner_id || ':' || kind || ':' || source_id::text,
        'UTF8'
      )),
      'hex'
    ) as h
  ) digest;
$$;--> statement-breakpoint
DROP INDEX IF EXISTS "diagrams_user_updated_idx";--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "diagrams_user_updated_idx" ON "diagrams" USING btree ("user_id","updated_at" DESC,"id" DESC);--> statement-breakpoint
DROP INDEX IF EXISTS "sheet_workbooks_user_updated_idx";--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "sheet_workbooks_user_updated_idx" ON "sheet_workbooks" USING btree ("user_id","updated_at" DESC,"id" DESC);--> statement-breakpoint
DROP INDEX IF EXISTS "presentations_user_updated_idx";--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "presentations_user_updated_idx" ON "presentations" USING btree ("user_id","updated_at" DESC,"id" DESC);--> statement-breakpoint
DROP INDEX IF EXISTS "illustrator_documents_user_updated_idx";--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "illustrator_documents_user_updated_idx" ON "illustrator_documents" USING btree ("user_id","updated_at" DESC,"id" DESC);--> statement-breakpoint
DROP INDEX IF EXISTS "blender_scenes_user_updated_idx";--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "blender_scenes_user_updated_idx" ON "blender_scenes" USING btree ("user_id","updated_at" DESC,"id" DESC);--> statement-breakpoint
DROP INDEX IF EXISTS "cad_designs_user_updated_idx";--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "cad_designs_user_updated_idx" ON "cad_designs" USING btree ("user_id","updated_at" DESC,"id" DESC);--> statement-breakpoint
DROP INDEX IF EXISTS "document_states_user_idx";--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "document_states_user_idx" ON "document_states" USING btree ("user_id","updated_at" DESC,"id" DESC);
