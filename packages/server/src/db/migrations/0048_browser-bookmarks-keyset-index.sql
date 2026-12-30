-- expand: trailing id desc on the bookmarks owner index so the
-- (sort_order asc, id desc) keyset page (database.md §22) is an
-- index-ordered scan including the tie-break. Same index name,
-- wider key; the previous app version reads/writes unaffected.
-- Renumbered 0048 on fix-forward onto dev (dev migrations
-- through 0044); originally 0042 on the keyset stack.
DROP INDEX "browser_bookmarks_user_idx";--> statement-breakpoint
CREATE INDEX "browser_bookmarks_user_idx" ON "browser_bookmarks" USING btree ("user_id","sort_order","id" DESC);
