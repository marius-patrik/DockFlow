-- expand: trailing id on the downloads owner index so the
-- (created_at, id) keyset page (database.md §22) is an
-- index-ordered scan including the tie-break. Same index name,
-- wider key; the previous app version reads/writes unaffected.
-- Renumbered 0051 on fix-forward onto dev (dev migrations
-- through 0050); originally 0039 on the keyset stack.
DROP INDEX "browser_downloads_user_idx";--> statement-breakpoint
CREATE INDEX "browser_downloads_user_idx" ON "browser_downloads" USING btree ("user_id","created_at","id");
