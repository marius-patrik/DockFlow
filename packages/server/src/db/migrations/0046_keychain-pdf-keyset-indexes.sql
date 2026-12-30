-- expand: widen the keychain items/shares and pdf annotations
-- owner indexes to their keyset orders (database.md §22) so
-- the (title, id) asc, (created_at, id) desc and
-- (page, created_at, id) asc pages are index-ordered scans
-- including the tie-breaks. Same index names, wider keys; the
-- previous app version reads/writes unaffected. Numbered
-- 0046: 0040/0041 claimed by the queued tenant-RLS slice,
-- 0042 bookmarks, 0043 clipboard, 0044 creator, 0045
-- profiles + db connections.
DROP INDEX "keychain_items_user_idx";--> statement-breakpoint
CREATE INDEX "keychain_items_user_idx" ON "keychain_items" USING btree ("user_id","title","id");--> statement-breakpoint
DROP INDEX "keychain_shares_user_idx";--> statement-breakpoint
CREATE INDEX "keychain_shares_user_idx" ON "keychain_shares" USING btree ("user_id","created_at" DESC,"id" DESC);--> statement-breakpoint
DROP INDEX "pdf_annotations_user_file_idx";--> statement-breakpoint
CREATE INDEX "pdf_annotations_user_file_idx" ON "pdf_annotations" USING btree ("user_id","file_key","page","created_at","id");
