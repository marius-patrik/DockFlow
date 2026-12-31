-- idempotent: DROP IF EXISTS + CREATE IF NOT EXISTS, so applying
-- on a push-converged host (index already present) converges.
-- expand: widen the keychain items/shares and pdf annotations
-- owner indexes to their keyset orders (database.md §22) so
-- the (title, id) asc, (created_at, id) desc and
-- (page, created_at, id) asc pages are index-ordered scans
-- including the tie-breaks. Same index names, wider keys; the
-- previous app version reads/writes unaffected. IF EXISTS on
-- keychain_items_user_idx: dev migration 0043 already dropped
-- the prefix-redundant shape; this recreates it widened.
-- Renumbered 0058 on fix-forward onto dev (dev migrations
-- through 0052); originally 0046.
DROP INDEX IF EXISTS "keychain_items_user_idx";--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "keychain_items_user_idx" ON "keychain_items" USING btree ("user_id","title","id");--> statement-breakpoint
DROP INDEX IF EXISTS "keychain_shares_user_idx";--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "keychain_shares_user_idx" ON "keychain_shares" USING btree ("user_id","created_at" DESC,"id" DESC);--> statement-breakpoint
DROP INDEX IF EXISTS "pdf_annotations_user_file_idx";--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "pdf_annotations_user_file_idx" ON "pdf_annotations" USING btree ("user_id","file_key","page","created_at","id");
