-- expand: widen the clipboard owner index to the pinned-first
-- keyset order (database.md §22) so the (pinned, updated_at, id)
-- desc page is an index-ordered scan including the tie-break.
-- Same index name, wider key; the previous app version
-- reads/writes unaffected. Renumbered 0050 on fix-forward
-- onto dev (dev migrations through 0045); originally 0043.
DROP INDEX "clipboard_items_user_idx";--> statement-breakpoint
CREATE INDEX "clipboard_items_user_idx" ON "clipboard_items" USING btree ("user_id","pinned" DESC,"updated_at" DESC,"id" DESC);
