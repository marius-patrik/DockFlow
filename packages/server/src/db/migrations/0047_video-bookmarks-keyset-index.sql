-- expand: widen the video bookmarks owner/file index to its
-- keyset order (database.md §22) so the (position_sec, id)
-- asc page is an index-ordered scan including the tie-break.
-- Same index name, wider keys; the previous app version
-- reads/writes unaffected. The conversations trash keyset
-- rides the existing partial conversations_user_trash_idx
-- (user_id, deleted_at, id), scanned backwards for desc.
-- Numbered 0047: 0040/0041 claimed by the queued
-- tenant-RLS slice, 0042 bookmarks, 0043 clipboard, 0044
-- creator, 0045 profiles + db connections, 0046 keychain
-- items/shares + pdf annotations.
DROP INDEX "video_bookmarks_user_path_idx";--> statement-breakpoint
CREATE INDEX "video_bookmarks_user_path_idx" ON "video_bookmarks" USING btree ("user_id","path","position_sec","id");
