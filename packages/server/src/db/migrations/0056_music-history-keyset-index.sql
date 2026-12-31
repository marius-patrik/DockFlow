-- expand: music_history keyset index (database.md §22). The
-- history list pages on (played_at, id) descending in SQL; the
-- index carries the id tie-break so a page is an index range scan
-- at any history depth. Previous app version reads/writes the
-- same columns and is unaffected.
DROP INDEX "music_history_user_played_idx";--> statement-breakpoint
CREATE INDEX "music_history_user_played_idx" ON "music_history" USING btree ("user_id","played_at" DESC,"id" DESC);
