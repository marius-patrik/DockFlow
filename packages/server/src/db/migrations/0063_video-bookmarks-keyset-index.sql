-- idempotent: DROP IF EXISTS + CREATE IF NOT EXISTS, so applying
-- on a push-converged host (index already present) converges.
-- expand: widen the video bookmarks owner/file index to its
-- keyset order (database.md §22) so the (position_sec, id)
-- asc page is an index-ordered scan including the tie-break.
-- Same index name, wider keys; the previous app version
-- reads/writes unaffected. The conversations trash keyset
-- rides the existing partial conversations_user_trash_idx
-- (user_id, deleted_at, id), scanned backwards for desc.
-- Renumbered 0059 on fix-forward onto dev (dev migrations
-- through 0052); originally 0047 on the keyset stack.
DROP INDEX IF EXISTS "video_bookmarks_user_path_idx";--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "video_bookmarks_user_path_idx" ON "video_bookmarks" USING btree ("user_id","path","position_sec","id");
