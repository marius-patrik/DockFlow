-- database.md §9 (no bytes in Postgres) + §10 (audit indexes):
-- clipboard image copies reference content-addressed blobs instead
-- of carrying capped data URLs in the row. The legacy
-- image_data_url column stays for rows the maintenance backfill
-- has not drained yet (bounded per tick, unparseable values left
-- untouched); new writes store bytes in the blob store and set
-- only image_blob_sha, which blob GC counts as a reference.
-- Audit indexes rebuild newest-first per workspace and per entity
-- (entity gains created_at), matching the §10 read shape.
-- The mcp_tokens binding-pair CHECK gains `workspace_role is not
-- null`: without it a bound token with a null role evaluated the
-- CHECK to null and passed (found by live-PG smoke 2026-12-30).
ALTER TABLE "clipboard_items" ADD COLUMN IF NOT EXISTS "image_blob_sha" text;--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "clipboard_items_image_blob_idx" ON "clipboard_items" USING btree ("image_blob_sha");--> statement-breakpoint
DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'clipboard_items_image_blob_sha_hex') THEN ALTER TABLE "clipboard_items" ADD CONSTRAINT "clipboard_items_image_blob_sha_hex" CHECK ("clipboard_items"."image_blob_sha" is null or "clipboard_items"."image_blob_sha" ~ '^[0-9a-f]{64}$'); END IF; END $$;--> statement-breakpoint
DROP INDEX IF EXISTS "audit_events_workspace_idx";--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "audit_events_workspace_idx" ON "audit_events" USING btree ("workspace_id","created_at" DESC);--> statement-breakpoint
DROP INDEX IF EXISTS "audit_events_entity_idx";--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "audit_events_entity_idx" ON "audit_events" USING btree ("entity_type","entity_id","created_at" DESC);
--> statement-breakpoint
-- A bound token with a null role already fails closed at call time;
-- deleting it (never unbinding, which would widen access) lets the
-- corrected CHECK validate.
DELETE FROM "mcp_tokens" WHERE "workspace_id" is not null and "workspace_role" is null;--> statement-breakpoint
ALTER TABLE "mcp_tokens" DROP CONSTRAINT IF EXISTS "mcp_tokens_workspace_binding_pair";--> statement-breakpoint
ALTER TABLE "mcp_tokens" ADD CONSTRAINT "mcp_tokens_workspace_binding_pair" CHECK (("mcp_tokens"."workspace_id" is null and "mcp_tokens"."workspace_role" is null) or ("mcp_tokens"."workspace_id" is not null and "mcp_tokens"."workspace_role" is not null and "mcp_tokens"."workspace_role" in ('owner','admin','member')));
